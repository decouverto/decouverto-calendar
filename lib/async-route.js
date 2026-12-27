// Express 4 ignores the promise of an async route: without this, an error would stop the server
module.exports = function (route) {
    return function (req, res, next) {
        route(req, res, next).catch(next);
    };
};
