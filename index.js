const express = require("express");
const app = express();
const port = 2026;
const admin = require("./db/firebaseConfig").firebaseAdmin;
const cors = require("cors");
const multer = require("multer");

// Middlewares
app.use(cors());
app.use(express.json({ limit: '10mb' })); // 🔥 FIX

// Multer setup
const storage = multer.memoryStorage();
const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 }
});

// Firebase
const firestore = admin.firestore();
const realtimeDatabase = admin.database();


// API's
app.get("/get-admin-login", async (req, res) => {
    try {
        const snapshot = await realtimeDatabase
            .ref("adminlogin")
            .once("value");

        if (!snapshot.exists()) {
            return res.status(404).json({
                message: "No data found"
            });
        }

        res.status(200).json(snapshot.val());
    } catch (error) {
        res.status(500).json({
            error: error.message
        });
    }
});


// GET endpoint to fetch only unique main categories
app.get('/api/categories/main', async (req, res) => {
    try {
        const categoriesRef = realtimeDatabase.ref('categories');
        const snapshot = await categoriesRef.once('value');

        if (!snapshot.exists()) {
            return res.status(200).json([]);
        }

        // Use Set to store unique main categories
        const uniqueMainCategories = new Set();
        const mainCategories = [];

        snapshot.forEach((childSnapshot) => {
            const categoryData = childSnapshot.val();
            const mainCategory = categoryData.mainCategory;

            // Add to Set for uniqueness
            if (mainCategory && !uniqueMainCategories.has(mainCategory)) {
                uniqueMainCategories.add(mainCategory);

                // Add to array with ID
                mainCategories.push({
                    id: childSnapshot.key,
                    name: mainCategory,
                    createdAt: categoryData.createdAt,
                    updatedAt: categoryData.updatedAt
                });
            }
        });

        // Sort alphabetically
        mainCategories.sort((a, b) => a.name.localeCompare(b.name));

        res.status(200).json(mainCategories);
    } catch (error) {
        console.error('Error fetching main categories:', error);
        res.status(500).json({
            error: 'Failed to fetch main categories',
            details: error.message
        });
    }
});

// DELETE endpoint for categories
app.delete('/api/categories/:id', async (req, res) => {
    try {
        const { id } = req.params;

        if (!id) {
            return res.status(400).json({ error: 'Category ID is required' });
        }

        const categoryRef = realtimeDatabase.ref(`categories/${id}`);
        const snapshot = await categoryRef.once('value');

        if (!snapshot.exists()) {
            return res.status(404).json({ error: 'Category not found' });
        }

        await categoryRef.remove();

        res.status(200).json({
            message: 'Category deleted successfully',
            categoryId: id
        });

    } catch (error) {
        console.error('Error deleting category:', error);
        res.status(500).json({
            error: 'Failed to delete category',
            details: error.message
        });
    }
});

// PUT endpoint for updating categories
app.put('/api/categories/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { mainCategory, subcategory1, subcategory2 } = req.body;

        if (!id) {
            return res.status(400).json({ error: 'Category ID is required' });
        }

        if (!mainCategory || !subcategory1) {
            return res.status(400).json({
                error: 'Main category and subcategory1 are required'
            });
        }

        const categoryRef = realtimeDatabase.ref(`categories/${id}`);
        const snapshot = await categoryRef.once('value');

        if (!snapshot.exists()) {
            return res.status(404).json({ error: 'Category not found' });
        }

        // Create updated category data
        const updatedData = {
            mainCategory: mainCategory.trim(),
            subcategory1: subcategory1.trim(),
            subcategory2: subcategory2 ? subcategory2.trim() : null,
            updatedAt: new Date().toISOString()
        };

        // Keep the createdAt from original
        const originalData = snapshot.val();
        updatedData.createdAt = originalData.createdAt || new Date().toISOString();

        await categoryRef.update(updatedData);

        res.status(200).json({
            message: 'Category updated successfully',
            categoryId: id,
            data: updatedData
        });

    } catch (error) {
        console.error('Error updating category:', error);
        res.status(500).json({
            error: 'Failed to update category',
            details: error.message
        });
    }
});

// Add this error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({
        error: 'Something went wrong!',
        details: err.message
    });
});



//book deatils apis
// POST endpoint to save book details to Firestore
app.post('/api/books', upload.single('image'), async (req, res) => {
    try {
        const {
            category,
            bookName,
            author,
            quantity,
            offers,
            description
        } = req.body;

        // Validation
        if (!category || !bookName || !author || !quantity || !description) {
            return res.status(400).json({
                error: 'Required fields missing'
            });
        }

        let base64Image = null;
        let imageMimeType = null;

        // If image uploaded
        if (req.file) {
            base64Image = req.file.buffer.toString('base64');
            imageMimeType = req.file.mimetype;
        }

        // Firestore book object
        const bookData = {
            category: category,
            bookName: bookName.trim(),
            author: author.trim(),
            quantity: parseInt(quantity),
            offers: offers || '',
            description: description.trim(),

            // Image stored as Base64
            imageBase64: base64Image,       // 🔥 base64 string
            imageMimeType: imageMimeType,   // e.g. image/png

            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };

        // Save to Firestore
        const booksRef = firestore.collection('books');
        const docRef = await booksRef.add(bookData);

        res.status(201).json({
            message: 'Book added successfully',
            bookId: docRef.id,
            data: bookData
        });

    } catch (error) {
        console.error('Error saving book:', error);
        res.status(500).json({
            error: 'Failed to save book',
            details: error.message
        });
    }
});


// Add this to your existing server.js file

// POST endpoint to save help desk form data to Firestore
app.post('/api/helpdesk', upload.single('screenshot'), async (req, res) => {
    try {
        const {
            userName,
            email,
            phone,
            concern
        } = req.body;

        // Validation
        if (!userName || !phone || !concern) {
            return res.status(400).json({
                error: 'Required fields missing (userName, phone, concern)'
            });
        }

        // Validate concern length
        if (concern.length < 10) {
            return res.status(400).json({
                error: 'Concern description must be at least 10 characters'
            });
        }

        if (concern.length > 500) {
            return res.status(400).json({
                error: 'Concern description cannot exceed 500 characters'
            });
        }

        // Validate email if provided
        if (email && email.trim()) {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
                return res.status(400).json({
                    error: 'Invalid email format'
                });
            }
        }

        // Validate phone
        const phoneRegex = /^[\+]?[1-9][\d\s\-\(\)]{7,}$/;
        if (!phoneRegex.test(phone.replace(/[\s\-\(\)]/g, ''))) {
            return res.status(400).json({
                error: 'Invalid phone number format'
            });
        }

        let base64Image = null;
        let imageMimeType = null;
        let imageFileName = null;

        // If screenshot uploaded, convert to base64
        if (req.file) {
            base64Image = req.file.buffer.toString('base64');
            imageMimeType = req.file.mimetype;
            imageFileName = req.file.originalname;
        }

        // Generate unique ticket ID
        const ticketId = `HD-${Date.now().toString().slice(-8)}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`;

        // Firestore help desk object
        const helpdeskData = {
            ticketId: ticketId,
            userName: userName.trim(),
            email: email ? email.trim() : null,
            phone: phone.trim(),
            concern: concern.trim(),

            // Screenshot stored as Base64
            screenshotBase64: base64Image,
            screenshotMimeType: imageMimeType,
            screenshotFileName: imageFileName,
            hasScreenshot: !!base64Image,

            status: 'pending', // pending, in-progress, resolved
            priority: 'normal', // low, normal, high, urgent

            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };

        // Save to Firestore
        const helpdeskRef = firestore.collection('helpdesk');
        const docRef = await helpdeskRef.add(helpdeskData);

        res.status(201).json({
            message: 'Help desk request submitted successfully',
            ticketId: ticketId,
            requestId: docRef.id,
            data: {
                ticketId: ticketId,
                userName: helpdeskData.userName,
                email: helpdeskData.email,
                phone: helpdeskData.phone,
                hasScreenshot: helpdeskData.hasScreenshot,
                status: helpdeskData.status
            }
        });

    } catch (error) {
        console.error('Error saving help desk request:', error);
        res.status(500).json({
            error: 'Failed to save help desk request',
            details: error.message
        });
    }
});

// GET endpoint to fetch all help desk requests
app.get('/api/helpdesk', async (req, res) => {
    try {
        const helpdeskRef = firestore.collection('helpdesk');
        const snapshot = await helpdeskRef.orderBy('createdAt', 'desc').get();

        if (snapshot.empty) {
            return res.status(200).json([]);
        }

        const requests = [];
        snapshot.forEach(doc => {
            const data = doc.data();
            requests.push({
                id: doc.id,
                ticketId: data.ticketId,
                userName: data.userName,
                email: data.email,
                phone: data.phone,
                concern: data.concern,
                hasScreenshot: data.hasScreenshot,
                screenshotFileName: data.screenshotFileName,
                status: data.status,
                priority: data.priority,
                createdAt: data.createdAt,
                updatedAt: data.updatedAt
            });
        });

        res.status(200).json(requests);
    } catch (error) {
        console.error('Error fetching help desk requests:', error);
        res.status(500).json({
            error: 'Failed to fetch help desk requests',
            details: error.message
        });
    }
});

// GET endpoint to fetch a specific help desk request by ID (with image)
app.get('/api/helpdesk/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const docRef = firestore.collection('helpdesk').doc(id);
        const doc = await docRef.get();

        if (!doc.exists) {
            return res.status(404).json({ error: 'Help desk request not found' });
        }

        const data = doc.data();
        res.status(200).json({
            id: doc.id,
            ...data
        });

    } catch (error) {
        console.error('Error fetching help desk request:', error);
        res.status(500).json({
            error: 'Failed to fetch help desk request',
            details: error.message
        });
    }
});

// PUT endpoint to update help desk request status
app.put('/api/helpdesk/:id/status', async (req, res) => {
    try {
        const { id } = req.params;
        const { status, priority } = req.body;

        const validStatuses = ['pending', 'in-progress', 'resolved'];
        const validPriorities = ['low', 'normal', 'high', 'urgent'];

        if (status && !validStatuses.includes(status)) {
            return res.status(400).json({ error: 'Invalid status value' });
        }

        if (priority && !validPriorities.includes(priority)) {
            return res.status(400).json({ error: 'Invalid priority value' });
        }

        const docRef = firestore.collection('helpdesk').doc(id);
        const doc = await docRef.get();

        if (!doc.exists) {
            return res.status(404).json({ error: 'Help desk request not found' });
        }

        const updateData = {
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };

        if (status) updateData.status = status;
        if (priority) updateData.priority = priority;

        await docRef.update(updateData);

        res.status(200).json({
            message: 'Help desk request updated successfully',
            requestId: id
        });

    } catch (error) {
        console.error('Error updating help desk request:', error);
        res.status(500).json({
            error: 'Failed to update help desk request',
            details: error.message
        });
    }
});

// DELETE endpoint to delete a help desk request
app.delete('/api/helpdesk/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const docRef = firestore.collection('helpdesk').doc(id);
        const doc = await docRef.get();

        if (!doc.exists) {
            return res.status(404).json({ error: 'Help desk request not found' });
        }

        await docRef.delete();

        res.status(200).json({
            message: 'Help desk request deleted successfully',
            requestId: id
        });

    } catch (error) {
        console.error('Error deleting help desk request:', error);
        res.status(500).json({
            error: 'Failed to delete help desk request',
            details: error.message
        });
    }
});


// PUT endpoint to resolve a help desk request
app.put('/api/helpdesk/:id/resolve', async (req, res) => {
    try {
        const { id } = req.params;

        const docRef = firestore.collection('helpdesk').doc(id);
        const doc = await docRef.get();

        if (!doc.exists) {
            return res.status(404).json({ error: 'Help desk request not found' });
        }

        await docRef.update({
            resolved: true,
            status: 'resolved',
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        res.status(200).json({
            message: 'Help desk request resolved successfully',
            requestId: id
        });

    } catch (error) {
        console.error('Error resolving help desk request:', error);
        res.status(500).json({
            error: 'Failed to resolve help desk request',
            details: error.message
        });
    }
});

// PUT endpoint to reject a help desk request
app.put('/api/helpdesk/:id/reject', async (req, res) => {
    try {
        const { id } = req.params;

        const docRef = firestore.collection('helpdesk').doc(id);
        const doc = await docRef.get();

        if (!doc.exists) {
            return res.status(404).json({ error: 'Help desk request not found' });
        }

        await docRef.update({
            rejected: true,
            status: 'resolved', // You can keep status as resolved or create a new 'rejected' status
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        res.status(200).json({
            message: 'Help desk request rejected successfully',
            requestId: id
        });

    } catch (error) {
        console.error('Error rejecting help desk request:', error);
        res.status(500).json({
            error: 'Failed to reject help desk request',
            details: error.message
        });
    }
});

// PUT endpoint to reject a help desk request
app.put('/api/helpdesk/:id/reject', async (req, res) => {
    try {
        const { id } = req.params;

        const docRef = firestore.collection('helpdesk').doc(id);
        const doc = await docRef.get();

        if (!doc.exists) {
            return res.status(404).json({ error: 'Help desk request not found' });
        }

        await docRef.update({
            rejected: true,
            status: 'resolved', // You can keep status as resolved or create a new 'rejected' status
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        res.status(200).json({
            message: 'Help desk request rejected successfully',
            requestId: id
        });

    } catch (error) {
        console.error('Error rejecting help desk request:', error);
        res.status(500).json({
            error: 'Failed to reject help desk request',
            details: error.message
        });
    }
});
//signup apis
// Helper function to validate password requirements
const validatePassword = (password) => {
    const requirements = {
        length: password.length >= 6,
        letter: /[a-zA-Z]/.test(password),
        number: /\d/.test(password),
        special: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)
    };

    return Object.values(requirements).every(req => req === true);
};

// POST /api/users/signup
// userSignupAPI.js - Updated
app.post('/api/users/signup', async (req, res) => {
    try {
        const {
            fullName,
            phone,
            email,
            password,
            confirmPassword,
            termsAccepted,
            securityQuestion1,
            securityAnswer1,
            securityQuestion2,
            securityAnswer2,
            ...otherData
        } = req.body;

        console.log('Received signup data:', {
            fullName,
            phone,
            email,
            passwordLength: password?.length,
            confirmPasswordLength: confirmPassword?.length,
            termsAccepted,
            securityQuestion1,
            securityAnswer1,
            securityQuestion2,
            securityAnswer2
        });

        // Basic validation
        if (!fullName || !phone || !email || !password || !confirmPassword) {
            return res.status(400).json({
                success: false,
                message: 'All fields are required'
            });
        }

        // Validate terms acceptance
        if (!termsAccepted) {
            return res.status(400).json({
                success: false,
                message: 'You must accept the terms and conditions'
            });
        }

        // Phone validation
        const phoneRegex = /^[0-9]{10}$/;
        const cleanPhone = phone.replace(/\D/g, '');

        if (!phoneRegex.test(cleanPhone)) {
            return res.status(400).json({
                success: false,
                message: 'Please enter a valid 10-digit phone number'
            });
        }

        // Email validation
        const emailRegex = /\S+@\S+\.\S+/;
        if (!emailRegex.test(email)) {
            return res.status(400).json({
                success: false,
                message: 'Please enter a valid email address'
            });
        }

        // Password validation
        const validatePassword = (password) => {
            const requirements = {
                length: password.length >= 6,
                letter: /[a-zA-Z]/.test(password),
                number: /\d/.test(password),
                special: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)
            };

            return Object.values(requirements).every(req => req === true);
        };

        if (!validatePassword(password)) {
            return res.status(400).json({
                success: false,
                message: 'Password does not meet all requirements'
            });
        }

        // Password confirmation
        if (password !== confirmPassword) {
            return res.status(400).json({
                success: false,
                message: 'Passwords do not match'
            });
        }

        // Security questions validation
        if (!securityQuestion1 || !securityAnswer1 || !securityQuestion2 || !securityAnswer2) {
            return res.status(400).json({
                success: false,
                message: 'Please answer both security questions'
            });
        }

        if (securityQuestion1 === securityQuestion2) {
            return res.status(400).json({
                success: false,
                message: 'Please select different security questions'
            });
        }

        // Check if email already exists
        const usersRef = realtimeDatabase.ref('users');
        const snapshot = await usersRef.orderByChild('email').equalTo(email.toLowerCase()).once('value');

        if (snapshot.exists()) {
            return res.status(400).json({
                success: false,
                message: 'Email already registered'
            });
        }

        // Check if phone already exists
        const phoneSnapshot = await usersRef.orderByChild('phone').equalTo(cleanPhone).once('value');

        if (phoneSnapshot.exists()) {
            return res.status(400).json({
                success: false,
                message: 'Phone number already registered'
            });
        }

        // Create user data object
        const userData = {
            fullName: fullName.trim(),
            phone: cleanPhone,
            email: email.toLowerCase().trim(),
            password: password, // Storing directly as requested
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            accountStatus: 'active',
            termsAccepted: termsAccepted,
            securityQuestions: {
                question1: securityQuestion1,
                answer1: securityAnswer1.toLowerCase().trim(),
                question2: securityQuestion2,
                answer2: securityAnswer2.toLowerCase().trim()
            },
            lastLogin: null,
            loginAttempts: 0,
            profileCompleted: false,
            emailVerified: false,
            phoneVerified: false
        };

        // Save to Firebase Realtime Database
        // Using email as a key (sanitized for Firebase)
        const userKey = email.toLowerCase().replace(/[.#$[\]]/g, '_');
        const userRef = realtimeDatabase.ref(`users/${userKey}`);

        await userRef.set(userData);

        console.log('User created successfully:', userKey);

        return res.status(201).json({
            success: true,
            message: 'Account created successfully!',
            data: {
                email: userData.email,
                fullName: userData.fullName,
                accountStatus: userData.accountStatus
            }
        });

    } catch (error) {
        console.error('Signup error:', error);

        // Handle specific Firebase errors
        if (error.code === 'PERMISSION_DENIED') {
            return res.status(500).json({
                success: false,
                message: 'Database permission denied. Check Firebase rules.'
            });
        }

        return res.status(500).json({
            success: false,
            message: 'Server error. Please try again later.',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// userGetAPI.js
// In your backend (add to userSignupAPI.js or create new file)
app.post('/api/users/login', async (req, res) => {
    try {
        const { phone, password } = req.body;

        // Validation
        if (!phone || !password) {
            return res.status(400).json({
                success: false,
                message: 'Phone and password are required'
            });
        }

        const phoneRegex = /^[0-9]{10}$/;
        if (!phoneRegex.test(phone.replace(/\D/g, ''))) {
            return res.status(400).json({
                success: false,
                message: 'Please enter a valid 10-digit phone number'
            });
        }

        const cleanPhone = phone.replace(/\D/g, '');

        // Get all users
        const usersRef = realtimeDatabase.ref('users');
        const snapshot = await usersRef.once('value');

        if (!snapshot.exists()) {
            return res.status(401).json({
                success: false,
                message: 'Invalid phone number or password'
            });
        }

        const usersObj = snapshot.val();
        let userFound = null;

        // Find user by phone number
        Object.keys(usersObj).forEach(userKey => {
            const user = usersObj[userKey];
            if (user.phone === cleanPhone) {
                userFound = {
                    id: userKey,
                    ...user
                };
            }
        });

        // Check if user exists
        if (!userFound) {
            return res.status(401).json({
                success: false,
                message: 'Invalid phone number or password'
            });
        }

        // Check password (since it's stored directly)
        if (userFound.password !== password) {
            return res.status(401).json({
                success: false,
                message: 'Invalid phone number or password'
            });
        }

        // Remove sensitive data before sending response
        const { password: _, securityQuestions: __, ...safeUserData } = userFound;

        return res.status(200).json({
            success: true,
            message: 'Login successful',
            data: safeUserData
        });

    } catch (error) {
        console.error('Login error:', error);

        return res.status(500).json({
            success: false,
            message: 'Server error. Please try again later.',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// Reset Password API - Only updates password field
app.put('/api/users/reset-password', async (req, res) => {
    try {
        const { phone, password } = req.body;

        // Validation
        if (!phone || !password) {
            return res.status(400).json({
                success: false,
                message: 'Phone and password are required'
            });
        }

        const phoneRegex = /^[0-9]{10}$/;
        if (!phoneRegex.test(phone.replace(/\D/g, ''))) {
            return res.status(400).json({
                success: false,
                message: 'Please enter a valid 10-digit phone number'
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                success: false,
                message: 'Password must be at least 6 characters long'
            });
        }

        const cleanPhone = phone.replace(/\D/g, '');

        // Get all users
        const usersRef = realtimeDatabase.ref('users');
        const snapshot = await usersRef.once('value');

        if (!snapshot.exists()) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        const usersObj = snapshot.val();
        let userKey = null;

        // Find user by phone number
        Object.keys(usersObj).forEach(key => {
            const user = usersObj[key];
            if (user.phone === cleanPhone) {
                userKey = key;
            }
        });

        if (!userKey) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // Update only the password field
        await realtimeDatabase.ref(`users/${userKey}`).update({
            password: password
        });

        return res.status(200).json({
            success: true,
            message: 'Password reset successfully'
        });

    } catch (error) {
        console.error('Password reset error:', error);

        return res.status(500).json({
            success: false,
            message: 'Server error. Please try again later.',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});


app.get('/api/users', async (req, res) => {
    try {
        const usersRef = realtimeDatabase.ref('users');
        const snapshot = await usersRef.once('value');

        if (!snapshot.exists()) {
            return res.status(200).json({
                success: true,
                message: 'No users found',
                data: {}
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Users fetched successfully',
            data: snapshot.val()
        });

    } catch (error) {
        console.error('Error fetching users:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to fetch users',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

app.put('/updateuser/:phone', async (req, res) => {
    try {
        const { phone } = req.params;
        const { fullName } = req.body;

        if (!fullName) {
            return res.status(400).json({
                success: false,
                message: 'fullName is required'
            });
        }

        const usersRef = realtimeDatabase.ref('users');
        const snapshot = await usersRef.once('value');

        if (!snapshot.exists()) {
            return res.status(404).json({
                success: false,
                message: 'No users found'
            });
        }

        const users = snapshot.val();

        // 🔍 Find user key by phone number
        const userKey = Object.keys(users).find(
            key => users[key].phone === phone
        );

        if (!userKey) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        // ✅ Update only fullName
        await realtimeDatabase
            .ref(`users/${userKey}`)
            .update({
                fullName,
                updatedAt: new Date().toISOString()
            });

        return res.status(200).json({
            success: true,
            message: 'User name updated successfully'
        });

    } catch (error) {
        console.error('Error updating user:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to update user',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});


// GET endpoint to fetch all books from Firestore
app.get('/api/books', async (req, res) => {
    try {
        const booksRef = firestore.collection('books');
        const snapshot = await booksRef.get();

        if (snapshot.empty) {
            return res.status(200).json([]);
        }

        const books = [];
        snapshot.forEach(doc => {
            const data = doc.data();

            // Convert Base64 image to data URL if exists
            let imageUrl = null;
            if (data.imageBase64 && data.imageMimeType) {
                imageUrl = `data:${data.imageMimeType};base64,${data.imageBase64}`;
            }

            // Map Firestore fields to your frontend expected format
            books.push({
                id: doc.id,
                title: data.bookName,
                author: data.author,
                category: data.category,
                subCategory: data.subCategory || '',
                subCategory2: data.subCategory2 || '',
                stock: data.quantity,
                price: data.price || 0,
                isbn: data.isbn || '',
                publisher: data.publisher || '',
                description: data.description || '',
                offers: data.offers || '',
                imageUrl: imageUrl,
                createdAt: data.createdAt,
                updatedAt: data.updatedAt,
                lastSoldDate: data.lastSoldDate || null
            });
        });

        // Sort by creation date (newest first)
        books.sort((a, b) => {
            if (!a.createdAt || !b.createdAt) return 0;
            return b.createdAt.toMillis() - a.createdAt.toMillis();
        });

        res.status(200).json(books);

    } catch (error) {
        console.error('Error fetching books:', error);
        res.status(500).json({
            error: 'Failed to fetch books',
            details: error.message
        });
    }
});

// GET endpoint to fetch single book by ID
app.get('/api/books/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const bookRef = firestore.collection('books').doc(id);
        const doc = await bookRef.get();

        if (!doc.exists) {
            return res.status(404).json({ error: 'Book not found' });
        }

        const data = doc.data();

        // Convert Base64 image to data URL if exists
        let imageUrl = null;
        if (data.imageBase64 && data.imageMimeType) {
            imageUrl = `data:${data.imageMimeType};base64,${data.imageBase64}`;
        }

        const book = {
            id: doc.id,
            title: data.bookName,
            author: data.author,
            category: data.category,
            subCategory: data.subCategory || '',
            subCategory2: data.subCategory2 || '',
            stock: data.quantity,
            price: data.price || 0,
            isbn: data.isbn || '',
            publisher: data.publisher || '',
            description: data.description || '',
            offers: data.offers || '',
            imageUrl: imageUrl,
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
            lastSoldDate: data.lastSoldDate || null
        };

        res.status(200).json(book);

    } catch (error) {
        console.error('Error fetching book:', error);
        res.status(500).json({
            error: 'Failed to fetch book',
            details: error.message
        });
    }
});

// PUT endpoint to update stock (add/reduce)
app.put('/api/books/:id/stock', async (req, res) => {
    try {
        const { id } = req.params;
        const { action, quantity } = req.body;

        if (!action || !quantity || isNaN(quantity)) {
            return res.status(400).json({ error: 'Invalid request' });
        }

        const bookRef = firestore.collection('books').doc(id);
        const doc = await bookRef.get();

        if (!doc.exists) {
            return res.status(404).json({ error: 'Book not found' });
        }

        const currentStock = doc.data().quantity || 0;
        let newStock;

        if (action === 'add') {
            newStock = currentStock + parseInt(quantity);
        } else if (action === 'reduce') {
            newStock = Math.max(0, currentStock - parseInt(quantity));
        } else {
            return res.status(400).json({ error: 'Invalid action' });
        }

        await bookRef.update({
            quantity: newStock,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        res.status(200).json({
            message: 'Stock updated successfully',
            newStock: newStock
        });

    } catch (error) {
        console.error('Error updating stock:', error);
        res.status(500).json({
            error: 'Failed to update stock',
            details: error.message
        });
    }
});

// PUT endpoint to restock
app.put('/api/books/:id/restock', async (req, res) => {
    try {
        const { id } = req.params;
        const { quantity } = req.body;

        if (!quantity || isNaN(quantity)) {
            return res.status(400).json({ error: 'Invalid quantity' });
        }

        const bookRef = firestore.collection('books').doc(id);
        const doc = await bookRef.get();

        if (!doc.exists) {
            return res.status(404).json({ error: 'Book not found' });
        }

        const currentStock = doc.data().quantity || 0;
        const newStock = currentStock + parseInt(quantity);

        await bookRef.update({
            quantity: newStock,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        res.status(200).json({
            message: 'Book restocked successfully',
            newStock: newStock
        });

    } catch (error) {
        console.error('Error restocking book:', error);
        res.status(500).json({
            error: 'Failed to restock book',
            details: error.message
        });
    }
});

// DELETE endpoint to delete a book
app.delete('/api/books/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const bookRef = firestore.collection('books').doc(id);
        const doc = await bookRef.get();

        if (!doc.exists) {
            return res.status(404).json({ error: 'Book not found' });
        }

        await bookRef.delete();

        res.status(200).json({
            message: 'Book deleted successfully'
        });

    } catch (error) {
        console.error('Error deleting book:', error);
        res.status(500).json({
            error: 'Failed to delete book',
            details: error.message
        });
    }
});


app.listen(port, () => {
    console.log(`Server started on port ${port}`);
    console.log(`Categories API available at: http://localhost:${port}/api/categories`);
});