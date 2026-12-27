var express = require('express');
var router = express.Router();

var asyncRoute = require('../lib/async-route.js');
var findById = require('../lib/find-by-id.js');
var connections = require('../lib/connections.js');
var Events = connections.Events;
var Emails = connections.Emails;

var emailService = require('../lib/emails.js');
var weekdays = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

function getHours(date) {
    return date.getHours() + 'h' + (date.getMinutes() < 10 ? '0' : '') + date.getMinutes();
}


function getDay(date) {
    return (date.getDate() < 10 ? '0' : '') + date.getDate() + '/' + (date.getMonth() + 1 < 10 ? '0' : '') + (date.getMonth() + 1);
}

/* GET unsubscribe page */
router.get('/:email', asyncRoute(async function (req, res) {
    var emails = await Emails.find({ email: req.params.email }).populate('event', { title: 1, start: 1, type: 1});
    // The event may have been deleted
    res.locals.email = emails.filter(function (email) {
        return email.event;
    });
    for (var i=0; i<res.locals.email.length; i++) {
        var start = new Date(res.locals.email[i].event.start);
        var text = 'Le ' + weekdays[start.getDay()] + ' ' +  getDay(start);

        if (res.locals.email[i].event.is_defined_end) {
            text += ' de ' + getHours(start) + ' à ';
            var end = new Date(res.locals.email[i].event.end);
            text += getHours(end);
        } else {
            text += ' à ' + getHours(start);
        }
        res.locals.email[i].event.formatedDate = text
    }
    res.locals.error = req.flash('error');
    res.locals.success = req.flash('success');
    res.render('email-page');
}));

router.get('/:email/:id', asyncRoute(async function (req, res) {
    try {
        /* Check if email still exists */
        var email = await findById(Emails, req.params.id);

        /* Unlike event */
        var event = await findById(Events, email.event);
        event.emails.pull(email._id);
        await event.save();

        /* Remove email */
        await Emails.deleteOne({ _id: email._id });
    } catch (err) {
        req.flash('error', 'Une erreur a été rencontrée.');
        return res.redirect('/email/' + req.params.email);
    }

    req.flash('success', 'Vous avez été désinscrits de l\'événement "' + event.title + '".');
    res.redirect('/email/' + req.params.email);
    emailService.unsubscribe(email, event);
}));

module.exports = router;
