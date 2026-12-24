const nodemailer = require('nodemailer');
const mongoose = require('mongoose');
const Contact = require('../../models/Contact');

// Handles POST /api/contact/submit, both as a Vercel function and as an
// Express route (see routes/contact.js).

const MAX_LENGTH = { firstName: 100, lastName: 100, email: 254, message: 5000 };

function clean(value) {
    return typeof value === 'string' ? value.trim() : '';
}

async function saveToDatabase(contact) {
    if (mongoose.connection.readyState !== 1) {
        await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    }
    await new Contact(contact).save();
}

async function sendEmail({ firstName, lastName, email, message }) {
    const name = `${firstName} ${lastName}`.trim().replace(/\s+/g, ' ');
    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS
        }
    });

    await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: process.env.RECEIVER_EMAIL || process.env.EMAIL_USER,
        replyTo: email,
        subject: `Contact form: ${name}`,
        // Plain text, so nothing a visitor types is treated as HTML
        text: `Name: ${name}\nEmail: ${email}\n\n${message}`
    });
}

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return res.status(405).json({ success: false, message: 'Method not allowed' });
    }

    let body;
    try {
        body = req.body || {}; // Vercel throws here if the JSON is invalid
    } catch (error) {
        return res.status(400).json({ success: false, message: 'Invalid request' });
    }

    const contact = {};
    for (const field of Object.keys(MAX_LENGTH)) {
        contact[field] = clean(body[field]);
        if (contact[field].length > MAX_LENGTH[field]) {
            return res.status(400).json({ success: false, message: `The ${field} field is too long` });
        }
    }

    if (!contact.firstName || !contact.email || !contact.message) {
        return res.status(400).json({ success: false, message: 'Please fill in all required fields' });
    }
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(contact.email)) {
        return res.status(400).json({ success: false, message: 'Please enter a valid email address' });
    }

    // Email and database are each optional, but at least one has to work
    const deliveries = [];
    if (process.env.EMAIL_USER && process.env.EMAIL_PASS) deliveries.push(sendEmail(contact));
    if (process.env.MONGODB_URI) deliveries.push(saveToDatabase(contact));
    if (deliveries.length === 0) {
        console.error('Contact form is not configured: set EMAIL_USER and EMAIL_PASS, or MONGODB_URI');
    }

    const results = await Promise.allSettled(deliveries);
    for (const result of results) {
        if (result.status === 'rejected') console.error('Contact form delivery error:', result.reason);
    }

    if (!results.some(result => result.status === 'fulfilled')) {
        return res.status(500).json({
            success: false,
            message: 'Sorry, your message could not be sent. Please try again later.'
        });
    }

    res.json({ success: true, message: 'Thank you for your message! We will get back to you soon.' });
};
