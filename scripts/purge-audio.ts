/**
 * Deletes expired learner recordings and unused reference uploads.
 * Run daily: `npm run audio:purge` (needs the same env as the app: DATABASE_URL and storage settings).
 */
import "dotenv/config";
import { purgeAudio } from "../src/server/audio";

purgeAudio()
  .then((r) => {
    console.log(`Deleted ${r.expired} expired recordings and ${r.orphans} unused reference recordings.`);
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
