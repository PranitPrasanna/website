const express = require('express');
const router = express.Router();
const Contact = require('../models/Contact');
const submitContact = require('../api/contact/submit');

// POST route for contact form (shared with the Vercel function)
router.post('/submit', submitContact);

// GET route to retrieve all contacts
router.get('/all', async (req, res) => {
    try {
        const contacts = await Contact.find().sort({ createdAt: -1 });
        res.json({
            success: true,
            count: contacts.length,
            data: contacts
        });
    } catch (error) {
        console.error('Error fetching contacts:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching contacts'
        });
    }
});

// GET route to test if API is working
router.get('/test', (req, res) => {
    res.json({ message: 'Contact API is working!' });
});

module.exports = router;