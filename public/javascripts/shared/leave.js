// "Se désinscrire" button of the red bar: unfolds the form that opens the list of a person's sign-ups
var toggleLeave = document.getElementById('toggle-leave');
var panelLeave = document.getElementById('panel-leave');
var formLeave = document.getElementById('form-leave');
var emailLeave = document.getElementById('email-leave');
var errorLeave = document.getElementById('error-leave');

function openPanel(open) {
    toggleLeave.setAttribute('aria-expanded', open ? 'true' : 'false');
    panelLeave.classList.toggle('open', open);
    (open ? emailLeave : toggleLeave).focus();
}

function showError(message) {
    errorLeave.textContent = message;
    errorLeave.hidden = !message;
    emailLeave.setAttribute('aria-invalid', message ? 'true' : 'false');
}

toggleLeave.addEventListener('click', function () {
    openPanel(toggleLeave.getAttribute('aria-expanded') !== 'true');
});

panelLeave.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') openPanel(false);
});

formLeave.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!emailLeave.checkValidity()) {
        showError('Saisissez une adresse complète, par exemple nom@exemple.fr.');
        emailLeave.focus();
        return;
    }
    window.location.href = '/email/' + encodeURIComponent(emailLeave.value);
});

emailLeave.addEventListener('input', function () {
    showError('');
});
