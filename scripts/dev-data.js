// Replaces the names and addresses of the participants in a copy of the production
// database, so that no e-mail reaches a real person. For the mongo shell, after each
// restore: see README.md.

// Production does not run MongoDB in Docker: the real sign-ups cannot be replaced by mistake
if (!ls('/').includes('/.dockerenv')) {
    throw new Error('This script only runs in the mongo container of a development machine.');
}

// A person keeps the same address for all their sign-ups
db.emails.distinct('email', { email: { $not: /@example\.org$/ } }).forEach((email, i) => {
    db.emails.updateMany({ email: email }, { $set: {
        email: 'inscrit' + (i + 1) + '@example.org',
        name: 'Nom' + (i + 1),
        firstname: 'Test'
    } });
});
