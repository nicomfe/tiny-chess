// Let POST /challenges redirect to the creator's seat, including without JS.
if ('FormDataEvent' in window) {
    document.querySelector('#random-color').hidden = false;
    document.querySelector('#create-game').addEventListener('formdata', ({ formData }) => {
        if (formData.get('white') === 'random') {
            formData.set('white', Math.random() < 0.5 ? 'creator' : 'opponent');
        }
    });
}
