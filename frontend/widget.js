(function() {
  // Prevent multiple injections
  if (document.getElementById('shopbot-widget-container')) return;

  // The base URL of the Vercel deployed app
  const CHATBOT_URL = 'https://shopbotcl.vercel.app/?widget=true';

  // Inject Styles
  const style = document.createElement('style');
  style.innerHTML = `
    #shopbot-widget-container {
      position: fixed;
      bottom: 20px;
      right: 20px;
      z-index: 999999;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    
    #shopbot-iframe-container {
      width: 380px;
      height: 600px;
      max-height: calc(100vh - 100px);
      max-width: calc(100vw - 40px);
      background: transparent;
      border-radius: 16px;
      box-shadow: 0 10px 40px rgba(0,0,0,0.2);
      overflow: hidden;
      margin-bottom: 16px;
      transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
      transform-origin: bottom right;
      transform: scale(0);
      opacity: 0;
      pointer-events: none;
    }
    
    #shopbot-iframe-container.is-open {
      transform: scale(1);
      opacity: 1;
      pointer-events: all;
    }
    
    #shopbot-iframe {
      width: 100%;
      height: 100%;
      border: none;
      background: #0f0f13; /* Dark mode fallback */
    }

    #shopbot-toggle-btn {
      width: 60px;
      height: 60px;
      border-radius: 50%;
      background: #004b93; /* The blue color from the user's screenshot */
      color: white;
      border: none;
      box-shadow: 0 4px 12px rgba(0, 75, 147, 0.3);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.2s ease, background 0.2s ease;
      animation: widgetPulse 2s cubic-bezier(0.4, 0, 0.6, 1) 3;
    }
    
    @keyframes widgetPulse {
      0% { box-shadow: 0 0 0 0 rgba(0, 75, 147, 0.7); }
      70% { box-shadow: 0 0 0 15px rgba(0, 75, 147, 0); }
      100% { box-shadow: 0 0 0 0 rgba(0, 75, 147, 0); }
    }
    
    #shopbot-toggle-btn:hover {
      transform: scale(1.05);
      background: #003a75;
    }
    
    #shopbot-toggle-btn svg {
      width: 28px;
      height: 28px;
      fill: currentColor;
    }
    
    /* Mobile responsive */
    @media (max-width: 480px) {
      #shopbot-widget-container {
        bottom: 10px;
        right: 10px;
      }
      #shopbot-iframe-container {
        width: calc(100vw - 20px);
        height: calc(100vh - 100px);
      }
    }
  `;
  document.head.appendChild(style);

  // Container
  const container = document.createElement('div');
  container.id = 'shopbot-widget-container';

  // Iframe Container
  const iframeContainer = document.createElement('div');
  iframeContainer.id = 'shopbot-iframe-container';
  
  const iframe = document.createElement('iframe');
  iframe.id = 'shopbot-iframe';
  iframe.src = CHATBOT_URL;
  iframeContainer.appendChild(iframe);

  // Toggle Button
  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'shopbot-toggle-btn';
  // Chat icon SVG
  toggleBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M20 2H4C2.9 2 2 2.9 2 4V22L6 18H20C21.1 18 22 17.1 22 16V4C22 2.9 21.1 2 20 2ZM17 11H7V9H17V11ZM14 14H7V12H14V14Z"/></svg>`;

  // Append elements
  container.appendChild(iframeContainer);
  container.appendChild(toggleBtn);
  document.body.appendChild(container);

  // Interaction Logic
  let isOpen = false;
  
  toggleBtn.addEventListener('click', () => {
    isOpen = !isOpen;
    if (isOpen) {
      iframeContainer.classList.add('is-open');
      // Change icon to X
      toggleBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41Z"/></svg>`;
    } else {
      iframeContainer.classList.remove('is-open');
      // Change icon back to Chat
      toggleBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M20 2H4C2.9 2 2 2.9 2 4V22L6 18H20C21.1 18 22 17.1 22 16V4C22 2.9 21.1 2 20 2ZM17 11H7V9H17V11ZM14 14H7V12H14V14Z"/></svg>`;
    }
  });

  // Listen for close event from inside the iframe
  window.addEventListener('message', (event) => {
    // Basic security check (allow Vercel or localhost)
    if (event.origin.includes('shopbotcl') || event.origin.includes('localhost') || event.origin.includes('127.0.0.1')) {
      if (event.data === 'shopbot-close') {
        if (isOpen) toggleBtn.click(); // Programmatically close
      }
    }
  });

})();
