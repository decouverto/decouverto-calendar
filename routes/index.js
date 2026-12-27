var express = require('express');
var router = express.Router();
var ics = require('ics');
var asyncRoute = require('../lib/async-route.js');
var findById = require('../lib/find-by-id.js');
var connections = require('../lib/connections.js');
var Events = connections.Events;


function getHours(date) {
    var h = date.getHours(),
        m = date.getMinutes();
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}

function getDay(date) {
    var h = date.getDate(),
        m = date.getMonth()+1,
        y = date.getFullYear();
    return (h < 10 ? '0' : '') + h + '/' + (m < 10 ? '0' : '') + m + '/' + y;
} 

var weekdays = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

function formatDate(event) {
    var start = new Date(event.start);
    var text = 'Le ' + weekdays[start.getDay()] + ' ' +  getDay(start);

    if (event.is_defined_end) {
        text += ' de ' + getHours(start) + ' à ';
        var end = new Date(event.end);
        text += getHours(end);
    } else {
        text += ' à ' + getHours(start);
    }
    return text;
}

async function findNextEvents() {
    var searchDate = new Date();
    searchDate.setHours(searchDate.getHours()-1);
    var events = await Events.find({ start: { $gte: searchDate }}).sort({start: 'asc'});
    for(var i=0; i<events.length; i++) {
        events[i].formatedDate = formatDate(events[i]);
    }
    return events;
}

/* GET home page */
router.get('/', asyncRoute(async function (req, res) {
    try {
        res.locals.events = await findNextEvents();
    } catch (err) {
        res.locals.events = [];
    }
    res.render('index');
}));

router.get('/evenement/:id', asyncRoute(async function (req, res) {
    var events = await findNextEvents();
    var event = events.find(function (event) {
        return event.id == req.params.id;
    });
    if (!event) return res.redirect('/');
    res.locals.event = event;
    res.render('event');
}));


/**
 * Create ICS file for calendar apps
 */
function dateForICS(rawDate) {
    var date = new Date(rawDate);
    return [date.getFullYear(), date.getMonth()+1, date.getDate(), date.getHours(), date.getMinutes()]
}
router.get('/ics-file/:id', asyncRoute(async function(req, res, next) {
    var event = await findById(Events, req.params.id);

    var obj = {
        start: dateForICS(event.start),
        title: event.title,
        description: 'Vous avez été inscrits de l\'événement "' + event.title + '". Plus d’information sur https://calendrier.decouverto.fr/#/' + event.id,
        url: 'https://calendrier.decouverto.fr/#/' + event.id,
        status: 'CONFIRMED'
    }

    if (event.is_located) {
        obj.location = event.location.name + ' (lat: ' + event.location.lat + ', long: ' + event.location.long + ')';
        obj.description = obj.description + ' Localisation: ' + obj.location;
        obj.geo = { lat: event.location.lat, lon: event.location.long };
    } 

    if (event.is_defined_end) {
        obj.end = dateForICS(event.end);
    } else {
        var replacementEnd = new Date(event.start);
        replacementEnd.setHours(23);
        replacementEnd.setMinutes(59);
        obj.end = dateForICS(replacementEnd);
    }

    ics.createEvent(obj, (error, value) => {
        if (error) return next(error);
        res.setHeader('Content-Type', 'text/plain');
        res.setHeader('Content-Disposition', `attachment; filename="evenement_decouverto.ics"`);
        res.send(value);
    });
}));

module.exports = router;
