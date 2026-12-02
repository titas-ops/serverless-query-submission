const API_URL = 'https://krg98rpskb.execute-api.ap-south-1.amazonaws.com/contact';

// Navigation menu
const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('.main-nav');
const navLinks = document.querySelectorAll('.nav-link');

if (menuButton && navigation) {
  menuButton.addEventListener('click', () => {
    const isOpen = navigation.classList.toggle('open');
    menuButton.setAttribute('aria-expanded', String(isOpen));
  });
}

navLinks.forEach((link) => {
  link.addEventListener('click', () => {
    navigation?.classList.remove('open');
    menuButton?.setAttribute('aria-expanded', 'false');
  });
});

// Appointment date validation
const dateInput = document.getElementById('date');

if (dateInput) {
  const today = new Date();
  const localToday = new Date(
    today.getTime() - today.getTimezoneOffset() * 60000
  ).toISOString().split('T')[0];

  dateInput.min = localToday;
}

// Appointment form submission
const bookingForm = document.getElementById('booking-form');
const formMessage = document.getElementById('form-message');

if (bookingForm) {
  bookingForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (!bookingForm.reportValidity()) return;

    const submitButton = bookingForm.querySelector('[type="submit"]');

    // Read appointment details using the form field IDs
    const appointmentData = {
      name: document.getElementById('name')?.value.trim() || '',
      mobile: document.getElementById('mobile')?.value.trim() || '',
      email: document.getElementById('email')?.value.trim() || '',
      specialization: document.getElementById('specialization')?.value || '',
      gender: document.getElementById('gender')?.value || '',
      date: document.getElementById('date')?.value || '',
      time: document.getElementById('time')?.value || ''
    };

    try {
      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = 'Submitting...';
      }

      if (formMessage) {
        formMessage.textContent = 'Submitting your appointment request...';
      }

      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(appointmentData)
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Unable to submit appointment.');
      }

      if (formMessage) {
        formMessage.textContent = result.emailSent
          ? 'Your appointment request has been saved successfully. The hospital has been notified.'
          : 'Your appointment request has been saved, but the email notification could not be sent.';
      }

      bookingForm.reset();

      if (dateInput) {
        const today = new Date();
        dateInput.min = new Date(
          today.getTime() - today.getTimezoneOffset() * 60000
        ).toISOString().split('T')[0];
      }

    } catch (error) {
      console.error('Appointment submission error:', error);

      if (formMessage) {
        formMessage.textContent =
          'Sorry, your appointment request could not be submitted. Please try again.';
      }

    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = 'Book Appointment';
      }
    }
  });
}

// Footer year
const year = document.getElementById('year');

if (year) {
  year.textContent = new Date().getFullYear();
}