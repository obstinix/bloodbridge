import Link from 'next/link';
import styles from './Footer.module.css';

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerTop}>
        <div className={styles.footerBrand}>
          <div className={styles.footerLogo}><svg width="20" height="20" viewBox="0 0 24 24" fill="var(--crimson)" aria-hidden="true"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" /></svg><span><em>Blood</em>Bridge</span></div>
          <p className={styles.footerTagline}>Emergency blood response.<br />Every second counts.</p>
          <div className={styles.footerSocials}>
            <a href="https://github.com/obstinix/bloodbridge" aria-label="Source code on GitHub"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" /></svg></a>
          </div>
        </div>
        <nav className={styles.footerLinks} aria-label="Footer">
          {([
            ['For Donors', [['Become a Donor', '/register'], ['Digital Donor Card', '/donor-card'], ['Impact Tracker', '/dashboard/donor/impact'], ['Schedule Donation', '/dashboard/donor/schedule'], ['Compatibility Guide', '/compatibility']]],
            ['For Hospitals', [['Hospital Portal', '/login'], ['Submit Request', '/dashboard/hospital/submit-request'], ['Blood Inventory', '/inventory'], ['Hospital Map', '/map'], ['Embed Widget', '/widget']]],
            ['Explore', [['Leaderboard', '/leaderboard'], ['Rare Blood', '/rare-blood'], ['Assistant', '/chatbot'], ['Open Requests', '/emergency']]],
          ] as const).map(([title, links]) => (
            <div key={title} className={styles.footerCol}><h3>{title}</h3><ul>{links.map(([label, href]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul></div>
          ))}
        </nav>
      </div>
      <div className={styles.footerBottom}>
        <span>© 2026 BloodBridge</span>
        <span>Built with precision by <a href="https://github.com/obstinix" style={{ color: 'var(--crimson-text)', textDecoration: 'underline', textUnderlineOffset: 3 }}>obstinix</a></span>
        <span className={styles.footerRules}>Donor rules: National Blood Transfusion Council, India</span>
      </div>
    </footer>
  );
}
