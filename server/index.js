import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';

const app = express();
const server = createServer(app);
const io = new Server(server);

app.use(express.static('client'));
app.use('/shared', express.static('shared'));

io.on('connection', (socket) => console.log('접속:', socket.id));

server.listen(3000, () => console.log('http://localhost:3000'));
