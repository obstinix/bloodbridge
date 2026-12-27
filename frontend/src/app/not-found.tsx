import TopNav from '@/components/TopNav/TopNav';
import Button from '@/components/Button/Button';
import styles from './offline/offline.module.css';

export default function NotFound() {
  return (
    <>
      <TopNav />
      <main id="main" tabIndex={-1} className={styles.container}>
        <div className={styles.card}>
          <h1 className={styles.title}>Page not found</h1>
          <p className={styles.body}>This address does not lead anywhere. It may have moved, or the link may be incomplete.</p>
          <Button href="/">Back to the start</Button>
        </div>
      </main>
    </>
  );
}
