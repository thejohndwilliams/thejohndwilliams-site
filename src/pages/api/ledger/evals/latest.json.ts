// Stands in at the Worker's address until the Worker is deployed, so the page
// that asks for it gets the committed file and not a 404. A deployed Worker
// route answers first.
import latest from '../../../../../public/data/public-ledger/evals/latest.json';

export const prerender = true;
export const GET = () => new Response(JSON.stringify(latest), { headers: { 'Content-Type': 'application/json' } });
