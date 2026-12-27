var mongoose = require('mongoose');

// An unknown or malformed id gives a 404 error
module.exports = async function (Model, id) {
    var found = mongoose.isValidObjectId(id) ? await Model.findById(id) : null;
    if (!found) {
        var err = new Error('Élément introuvable');
        err.status = 404;
        throw err;
    }
    return found;
};
