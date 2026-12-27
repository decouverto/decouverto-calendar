var express = require('express');
var path = require('path');
var favicon = require('serve-favicon');
var logger = require('morgan');
var cookieParser = require('cookie-parser');
var bodyParser = require('body-parser');
var compress = require('compression');
var minifyTemplate = require('express-beautify').minify;

var passport = require('passport');
var hash = require('password-hash-and-salt');
var flash = require('connect-flash');
var helmet = require('helmet');
var session = require('express-session');
var MongoStore = require('connect-mongo').MongoStore;
var connections = require('./lib/connections.js');
var assetUrl = require('./lib/asset-url.js');

var app = express();

app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');
app.locals.asset = assetUrl;

app.use(favicon(path.join(__dirname, 'public', 'favicon.ico')));
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: false }));
app.use(cookieParser());

app.use(compress());

if (app.get('env') === 'development') {
    app.use(logger('dev'));
} else {
    app.use(compress());
    app.use(minifyTemplate());
}

app.use(express.static(path.join(__dirname, 'public')));

app.use(helmet());

app.use('/', require('./routes/index'));

app.use(session({
    secret: 'calendar website of the Découverto organization',
    name: 'decouverto-calendar-session',
    proxy: false,
    resave: true,
    saveUninitialized: true,
    // stringify: false keeps the format of the sessions already in the database
    store: MongoStore.create({
        clientPromise: connections.connect(),
        collectionName: 'sessions',
        stringify: false
    })
}));
app.use(flash());

app.use('/email/', require('./routes/email'));

app.use(passport.initialize());
app.use(passport.session());

app.use('/api/', require('./routes/api'));
app.use('/admin/', require('./routes/admin'));

// authentication
passport.serializeUser(function (model, done) {
    done(null, model.email);
});

passport.deserializeUser(function (email, done) {
    connections.findUserByEmail(email).then(function (model) {
        done(null, model ? { email: model.email } : false);
    }, done);
});

var LocalStrategy = require('passport-local').Strategy;

// define local strategy
passport.use('local', new LocalStrategy({
    usernameField: 'email',
    passwordField: 'password'
}, function (email, password, done) {
    // search in database
    connections.findUserByEmail(email).then(function (model) {
        if (!model) {
            return done(null, false, { message: 'invalid-email' });
        }
        // a JSON body can hold something else than text, which the hash function rejects
        if (typeof password !== 'string') {
            return done(null, false, { message: 'invalid-password' });
        }
        // test password
        hash(password).verifyAgainst(model.password, function (err, verified) {
            if (err || !verified) {
                return done(null, false, {
                    message: 'invalid-password'
                });
            } else {
                var returnmodel = {
                    email: model.email
                };
                return done(null, returnmodel, {
                    message: 'Connexion réussi.'
                });
            }
        });
    }, done);
}));

// catch 404 and forward to error handler
app.use(function (req, res, next) {
    var err = new Error('Élément introuvable');
    err.status = 404;
    next(err);
});

// error handlers

// development error handler
// will print stacktrace
if (app.get('env') === 'development') {
    app.use(function (err, req, res, next) {
        res.status(err.status || 500);
        res.render('error', {
            message: err.message,
            status: err.status || 500,
            error: err
        });
    });
}

// production error handler
// no stacktraces leaked to user
app.use(function (err, req, res, next) {
    res.status(err.status || 500);
    res.render('error', {
        message: err.message,
        status: err.status || 500,
        error: {}
    });
});

module.exports = app;