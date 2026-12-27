var mongoose = require('mongoose');
var isDocker = require('./is-docker.js');

var eventSchema = require('../schemas/event.js');
var emailSchema = require('../schemas/email.js');

var uri = 'mongodb://' + (isDocker() ? 'mongo' : 'localhost') + ':27017/decouverto-calendar';
var connection = mongoose.createConnection();

var Events = connection.model('Events', eventSchema);
var Emails = connection.model('Emails', emailSchema);

var client;

// Connects once: every caller gets the same promise, which resolves to the client
function connect() {
    if (!client) {
        client = connection.openUri(uri).then(function () {
            return connection.getClient();
        });
    }
    return client;
}

// The accounts belong to decouverto-website: they are only read here.
// E-mails are compared without case, as that site does.
async function findUserByEmail(email) {
    if (typeof email !== 'string') return null;
    var users = (await connect()).db('decouverto').collection('users');
    return users.findOne({ email: email }, { collation: { locale: 'en', strength: 2 } });
}

module.exports = { Events, Emails, connect, findUserByEmail };