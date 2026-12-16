import { Component } from '@angular/core';

// Keep this page true to the code. If you add a tracker, analytics tool, cookie or new service
// provider, update sections 4 and 5 first (and see DEPLOYMENT.md: a tracker may need a consent banner).
@Component({
  selector: 'app-privacy-policy',
  standalone: true,
  template: `
    <div class="legal-page">
      <div class="container">
        <h1>Privacy policy</h1>
        <p class="updated">Last updated: December 13, 2026</p>

        <p>This policy explains what information DGH Tech Solutions ("we") collects when you use
        dghtechsolutions.com, why, who helps us process it, and the choices you have.</p>

        <h2>1. Information we collect</h2>
        <ul>
          <li><strong>Your account:</strong> name, email address and password. Passwords are stored only as a
            one-way hash; we can't read them.</li>
          <li><strong>What you do on the platform:</strong> course enrollments and progress, your code in
            exercises and playgrounds, reviews, and the tasks, job applications, interviews and study tracks you
            add to your workspace.</li>
          <li><strong>Purchases:</strong> what you bought, the amount, the date and the payment status. Payments
            are handled by Stripe on Stripe's own checkout page: we never see or store your card number.</li>
          <li><strong>Email preferences:</strong> whether you chose to receive announcement emails, and when you
            turned them on or off.</li>
          <li><strong>Contact form:</strong> your name, email address, optional phone number and your message.</li>
          <li><strong>Publishers and affiliates:</strong> the account and payout details needed to work with you.</li>
          <li><strong>Usage statistics:</strong> which pages are visited (the page address only, without any
            link parameters), the referring page, device type
            (desktop, tablet or mobile) and browser name. To count each visitor once per page per day we use a
            one-way hash of the IP address and browser; we don't store IP addresses in our database. For QR
            codes we record only the time of each scan.</li>
          <li><strong>Server logs:</strong> like most websites, our web server logs requests, including IP
            addresses, for security and troubleshooting. These logs are overwritten automatically after a short
            time.</li>
        </ul>

        <h2>2. How we use it</h2>
        <p>To run your account and the courses, exercises and workspace you use; to process purchases and grant
        access to what you bought; to answer your messages; only if you opt in, to email you announcements
        about new courses and live classes; to keep the site secure (for example, limiting
        repeated login attempts); and to understand, in aggregate, which pages are useful. We don't sell your
        information, show ads, or use it for advertising.</p>

        <h2>3. Code you run</h2>
        <p>Code exercises and playgrounds run in your own browser; we don't execute your code on our servers.
        When you're signed in, your code is saved to your account automatically as you work, so you can pick up
        where you left off. When you're not signed in, it's kept only in your browser.</p>

        <h2>4. Cookies and browser storage</h2>
        <p>Our site sets <strong>no cookies</strong> and uses no advertising or tracking tools. Your browser's
        local storage is used only for features you use: keeping you signed in, your cart before you sign in,
        code drafts while you're not signed in, display preferences, and which notifications you've already seen. Clearing your
        browser data removes them. Our usage statistics store nothing on your device.</p>
        <p>Some features load pages from other companies, which may set their own cookies under their own
        policies: Stripe's checkout page when you pay, embedded lesson videos from YouTube (in privacy-enhanced
        mode) or Vimeo when a lesson includes one, and Zoom or Google Meet when you join a live class.</p>

        <h2>5. Service providers</h2>
        <p>We share information only with the companies that run parts of the service for us, and only what
        they need: <strong>DigitalOcean</strong> (server hosting), <strong>Cloudflare</strong> (network delivery
        and protection), <strong>MongoDB Atlas</strong> (database), <strong>Amazon Web Services</strong> (file
        storage, encrypted backups and sending email) and <strong>Stripe</strong> (payments). We may also disclose information
        when the law requires it. Some of these providers may process data outside your country.</p>

        <h2>6. How long we keep it</h2>
        <p>Account and workspace data: while your account exists. Purchase records: as long as needed for
        accounting and tax obligations. Contact messages: as long as needed to answer and follow up. Database
        backups are encrypted and deleted automatically within about two months.</p>

        <h2>7. Security</h2>
        <p>HTTPS everywhere, hashed passwords, private file storage with short-lived download links, encrypted
        backups, access controls and rate limiting. No system is perfectly secure, but we work to protect your
        information and will act promptly if something goes wrong.</p>

        <h2>8. Your choices</h2>
        <p>You can view and update your profile in your account. Announcement emails are off unless you turn
        them on; every announcement has a one-click unsubscribe link, and you can switch them off at any time in
        Profile &amp; Settings. To get a copy of your data, correct it, or have
        your account and data deleted, email us at the address below; we'll respond within 30 days.</p>

        <h2>9. Children</h2>
        <p>The site is not directed to children under 13, and we don't knowingly collect their information. If
        you believe a child has given us information, contact us and we'll delete it.</p>

        <h2>10. Changes</h2>
        <p>If we change this policy, we'll update the date above. Significant changes will be announced on the site.</p>

        <h2>11. Contact</h2>
        <p>Questions or requests: privacy&#64;dghtechsolutions.com</p>
      </div>
    </div>
  `,
  styles: [`
    .legal-page { padding:8rem 1.5rem 5rem; min-height:100vh; }
    .container { max-width:760px; margin:0 auto; }
    h1 { font-size: clamp(2rem,4vw,3rem); font-weight:700; letter-spacing:-.02em; line-height:1.1; color:var(--clr-dark); margin-bottom:.5rem; }
    .updated { color:var(--clr-text); font-size:.9rem; margin-bottom:2rem; }
    h2 { font-size:1.2rem; font-weight:700; color:var(--clr-dark); margin:2rem 0 .75rem; }
    p { color:var(--clr-text); line-height:1.8; margin-bottom:.75rem; }
    ul { color:var(--clr-text); line-height:1.8; padding-left:1.25rem; margin:0; }
    li { margin-bottom:.5rem; }
    strong { color:var(--clr-dark); font-weight:600; }
  `],
})
export class PrivacyPolicyComponent {}
