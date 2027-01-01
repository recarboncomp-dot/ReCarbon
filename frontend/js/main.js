/* ============================================
   RECARBON - Main JS
   ============================================ */

document.addEventListener('DOMContentLoaded', () => {

  /* ---- Navbar scroll effect ---- */
  const navbar = document.getElementById('navbar');
  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 40);
  });

  /* ---- Mobile hamburger ---- */
  const hamburger = document.querySelector('.nav-hamburger');
  const navLinks = document.querySelector('.nav-links');
  hamburger?.addEventListener('click', () => {
    navLinks.classList.toggle('open');
  });

  // close on link click
  document.querySelectorAll('.nav-links a').forEach(a => {
    a.addEventListener('click', () => navLinks.classList.remove('open'));
  });

  /* ---- Intersection Observer: fade-up & fade-in ---- */
  const observerOptions = { threshold: 0.12 };
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, observerOptions);

  document.querySelectorAll('.fade-up, .fade-in').forEach(el => observer.observe(el));

  /* ---- Funding bars animation ---- */
  const barObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.querySelectorAll('.funding-bar-fill').forEach(bar => {
          bar.classList.add('animated');
        });
        barObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.3 });

  const fundingSection = document.querySelector('.funding-items');
  if (fundingSection) barObserver.observe(fundingSection);

  /* ---- Contact form ---- */
  const form = document.getElementById('contactForm');
  const statusEl = document.getElementById('contactFormStatus');
  const submitBtn = form?.querySelector('.form-submit');

  const fieldRules = {
    first_name: {
      label: 'First name',
      validate: value => value.length >= 2 ? '' : 'First name must be at least 2 characters.'
    },
    last_name: {
      label: 'Last name',
      validate: value => value.length >= 2 ? '' : 'Last name must be at least 2 characters.'
    },
    email: {
      label: 'Email',
      validate: value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? '' : 'Enter a valid email address.'
    },
    company: {
      label: 'Organisation',
      validate: value => value.length === 0 || value.length >= 2 ? '' : 'Organisation must be at least 2 characters.'
    },
    message: {
      label: 'Message',
      validate: value => value.length >= 10 ? '' : 'Message must be at least 10 characters.'
    }
  };

  const setStatus = (message, type = '') => {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.className = `form-status${type ? ` form-status--${type}` : ''}`;
  };

  const setFieldState = (field, message) => {
    field.setCustomValidity(message);
    field.classList.toggle('is-invalid', Boolean(message));
  };

  const validateField = (field) => {
    const rule = fieldRules[field.name];
    if (!rule) return true;
    const value = field.value.trim();
    const message = rule.validate(value);
    setFieldState(field, message);
    return !message;
  };

  if (form) {
    form.querySelectorAll('.form-input, .form-textarea').forEach(field => {
      field.addEventListener('input', () => validateField(field));
      field.addEventListener('blur', () => validateField(field));
    });

    // Messages with a file are emailed (with the attachment) through FormSubmit
    const sendByEmail = () => {
      const extra = {
        _subject: 'New message with attachment - ReCarbon website',
        _next: window.location.href.split('#')[0] + '#contact'
      };
      Object.entries(extra).forEach(([name, value]) => {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = name;
        input.value = value;
        form.appendChild(input);
      });
      form.action = 'https://formsubmit.co/recarbon.comp@gmail.com';
      form.submit();
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      setStatus('');

      const fields = [...form.querySelectorAll('.form-input, .form-textarea')];
      const isValid = fields.reduce((valid, field) => validateField(field) && valid, true);

      if (!isValid || !form.checkValidity()) {
        form.reportValidity();
        setStatus('Please fix the highlighted fields.', 'error');
        return;
      }

      const fileInput = form.querySelector('#attachment');
      const file = fileInput?.files[0];
      if (file && file.size > 10 * 1024 * 1024) {
        setStatus('The file is larger than 10 MB. Please choose a smaller one.', 'error');
        return;
      }

      const originalText = submitBtn?.textContent || 'Send Message →';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending…';
      }

      try {
        const formData = Object.fromEntries(new FormData(form).entries());

        delete formData.attachment; // Firestore cannot store a file
        if (file) formData.message += `\n\n[Attached file: ${file.name}]`;

        setStatus('Sending…', '');

        let firebaseResult = null;
        if (window.FirebaseService && typeof FirebaseService.saveSubmission === 'function') {
          const writePromise = FirebaseService.saveSubmission(formData);
          const timeoutPromise = new Promise((_, reject) => {
            window.setTimeout(() => reject(new Error('Firebase write timed out after 15 seconds')), 15000);
          });

          firebaseResult = await Promise.race([writePromise, timeoutPromise]);
          console.info('Saved submission to Firebase', firebaseResult?.id || '(no id returned)');
        } else {
          throw new Error('Firebase service is not available');
        }

        // Keep a local copy as a backup after Firebase succeeds.
        await RecarbonDB.addSubmission({
          ...formData,
          firebase_id: firebaseResult?.id || null
        });

        if (file) { sendByEmail(); return; }

        form.reset();
        fields.forEach(field => setFieldState(field, ''));
        setStatus('Thank you! Your message has been sent.', 'success');
        if (submitBtn) submitBtn.textContent = 'Message Sent ✓';

        window.setTimeout(() => {
          setStatus('');
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = originalText;
          }
        }, 3000);
      } catch (error) {
        console.error('Submission failed', error);
        if (file) { sendByEmail(); return; } // the email still carries the message and file
        setStatus('Something went wrong. Please email us instead.', 'error');
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = originalText;
        }
      }
    });
  }

  /* ---- Smooth anchor scroll with offset ---- */
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', (e) => {
      const target = document.querySelector(anchor.getAttribute('href'));
      if (target) {
        e.preventDefault();
        const offset = 72;
        const top = target.getBoundingClientRect().top + window.scrollY - offset;
        window.scrollTo({ top, behavior: 'smooth' });
      }
    });
  });

});