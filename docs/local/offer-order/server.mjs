import {createServer} from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const server=await createServer({root,configFile:false,plugins:[react()],server:{host:'127.0.0.1',port:5211,strictPort:true},appType:'mpa'});
await server.listen();console.log('http://127.0.0.1:5211/docs/local/offer-order/review.html');
