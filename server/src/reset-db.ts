// Recria a base de dados a partir do seed.json: npm run db:reset -w server
import { store } from './store';

const parks = store.reset();
console.log(`Base de dados reposta com ${parks.length} parques de exemplo.`);
