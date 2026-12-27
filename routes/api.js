var express = require('express');
var router = express.Router();
var auth = require('../policies/auth.js');
var path = require('path');
var fs = require('fs');

var asyncRoute = require('../lib/async-route.js');
var findById = require('../lib/find-by-id.js');
var connections = require('../lib/connections.js');
var Events = connections.Events;
var Emails = connections.Emails;

var emailService = require('../lib/emails.js');

function generateRandomString(length) {
    var characters = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    var randomString = '';
  
    for (let i = 0; i < length; i++) {
      var randomIndex = Math.floor(Math.random() * characters.length);
      randomString += characters.charAt(randomIndex);
    }
  
    return randomString;
}

async function removeImage(filename) {
    if (filename == '' || typeof filename === 'undefined') return;
    // force: the file may already be gone
    await fs.promises.rm(path.resolve(__dirname, '../public/images/', filename), { force: true });
}

var multer = require('multer');
var upload = multer({
    storage: multer.diskStorage({
        destination: function (req, file, cb) {
            cb(null, path.resolve(__dirname, '../public/images/'));
        },
        filename: function (req, file, cb) {
            cb(null, generateRandomString(7) + '.png');
        }
    })
});

router.get('/events/', auth, asyncRoute(async function(req, res) {
    res.json(await Events.find());
}));

router.get('/events/types', auth, asyncRoute(async function(req, res) {
    res.json(await Events.distinct('type'));
}));


router.post('/events/', auth, upload.single('file'), asyncRoute(async function(req, res) {
    var event = new Events();
    if (req.file === undefined) {
        event.filename = '';
    } else {
        event.filename = req.file.filename;
    }
    

    event.title = req.body.title;
    event.type = req.body.type;
    event.start = req.body.start;
    event.description = req.body.description;

    event.can_subscribe = req.body.can_subscribe;
    if (req.body.can_subscribe) {
        event.number_limit = req.body.number_limit;
    }
    event.is_defined_end = req.body.is_defined_end;
    if (req.body.is_defined_end) {
        event.end = req.body.end;
    }

    event.is_located = req.body.is_located;
    if (req.body.is_located) {
        event.location = {
            lat: req.body.lat,
            long: req.body.long,
            name: req.body.location_name
        };
    }

    event.walk_id = req.body.walk_id;
    event.initial_number_participants = req.body.initial_number_participants || 0;

    await event.save();
    res.json(event);
}));

router.get('/events/:id', auth, asyncRoute(async function(req, res) {
    res.json(await findById(Events, req.params.id));
}));
router.get('/events/:id/emails', auth, asyncRoute(async function(req, res) {
    var event = await findById(Events, req.params.id);
    await event.populate('emails', { name: 1, email: 1, firstname: 1 });
    res.json(event);
}));

router.put('/events/:id/image', auth, upload.single('file'), asyncRoute(async function(req, res) {
    if (req.file === undefined) {
        var err = new Error('You must upload a file.');
        err.status = 400;
        throw err;
    }
    var event = await findById(Events, req.params.id);
    await removeImage(event.filename);
    event.filename = req.file.filename;
    await event.save();
    res.json(event);
}));

router.delete('/events/:id/image', auth, asyncRoute(async function(req, res) {
    var event = await findById(Events, req.params.id);
    await removeImage(event.filename);
    event.filename = '';
    await event.save();
    res.json(event);
}));

router.put('/events/:id', auth, asyncRoute(async function(req, res) {
    var event = await findById(Events, req.params.id);
    event.title = req.body.title;
    event.type = req.body.type;
    event.start = req.body.start;
    event.description = req.body.description;


    event.can_subscribe = req.body.can_subscribe;
    if (req.body.can_subscribe) {
        event.number_limit = req.body.number_limit;
    }
    event.is_defined_end = req.body.is_defined_end;
    if (req.body.is_defined_end) {
        event.end = req.body.end;
    }

    event.is_located = req.body.is_located;
    if (req.body.is_located) {
        event.location = {
            lat: req.body.lat,
            long: req.body.long,
            name: req.body.location_name
        };
    }

    event.walk_id = req.body.walk_id;
    event.initial_number_participants = req.body.initial_number_participants || 0;

    await event.save();
    res.json(event);
}));

router.delete('/events/:id', auth, asyncRoute(async function(req, res) {
    var event = await findById(Events, req.params.id);
    await Emails.deleteMany({ _id: { $in: event.emails } });
    await removeImage(event.filename);
    await Events.deleteOne({ _id: event._id });
    res.json({ message: 'Successfully deleted' });
}));


router.get('/emails/', auth, asyncRoute(async function(req, res) {
    res.json(await Emails.find());
}));



router.post('/emails/', asyncRoute(async function(req, res) {
    var email = new Emails();

    email.name = req.body.name;
    email.email = req.body.email;
    email.firstname = req.body.firstname;
    email.event = req.body.event;

    var event = await findById(Events, req.body.event);
    await event.populate('emails', { email: 1 }); // Vérifier ici que le couple event - email soit unique
    if (Array.from(event.emails, x => x.email).includes(email.email) || event.emails.length == event.number_limit) {
        var err = new Error('Cannot subscribe');
        err.status = 403;
        throw err;
    }

    //event.initial_number_participants = event.initial_number_participants - 1; // if necessary
    await email.save();
    event.emails.push(email);
    await event.save();
    res.json(email);
    emailService.subscribe(email, event);
}));

router.post('/emails/custom', auth, function(req, res, next) {
    emailService.sendCustomMail(req.body, function(err) {
        if (err) return next(err);
        res.json({ sent: true })
    })
});

router.get('/emails/:email', auth, asyncRoute(async function(req, res) {
    res.json(await Emails.find({ email: req.params.email }).populate('event', { _id: 1, title: 1 }));
}));

router.delete('/emails/:id', auth, asyncRoute(async function(req, res) {
    /* Check if email still exists */
    var email = await findById(Emails, req.params.id);

    /* Unlike event */
    var event = await findById(Events, email.event);
    event.emails.pull(email._id);
    await event.save();

    /* Remove email */
    await Emails.deleteOne({ _id: email._id });
    res.json({ message: 'Successfully deleted' });
}));

module.exports = router;