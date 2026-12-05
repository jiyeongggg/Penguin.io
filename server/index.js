import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { registerLobby } from './net/lobby.js';

const app = express();
const server = createServer(app);
const io = new Server(server);

app.use(express.static('client'));
app.use('/shared', express.static('shared'));

if (process.argv.includes('--mocks')) {
  app.use('/mocks', express.static('mocks/client'));
  app.get('/game/dev.html', (_request, response) => {
    response.redirect('/mocks/game/dev.html');
  });
}

io.on('connection', (socket) => console.log('접속:', socket.id));
registerLobby(io);

server.listen(3000, () => console.log('http://localhost:3000'));
