const jwt = require('jsonwebtoken');
const ProjectMessage = require('../models/ProjectMessage');
const User = require('../models/User');
const ProjectCollab = require('../models/ProjectCollab');

const isValidId = (id) => typeof id === 'string' && /^[0-9a-fA-F]{24}$/.test(id);

async function canAccessProject(user, projectId) {
  if (!isValidId(projectId)) return false;
  if (user.role === 'admin') return !!(await ProjectCollab.exists({ _id: projectId }));
  return !!(await ProjectCollab.exists({
    _id: projectId,
    $or: [{ creatorId: user._id }, { 'members.userId': user._id }]
  }));
}

module.exports = (io) => {
  // Authentication Middleware
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (!token) return next(new Error('Authentication error: Token missing'));
      
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      
      if (!user) return next(new Error('Authentication error: User not found'));
      
      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User ${socket.user.name} connected to socket: ${socket.id}`);

    // Simple sliding-window per-socket event rate limiter (20 events / 10 seconds)
    const eventTimestamps = [];
    const checkRateLimit = () => {
      const now = Date.now();
      while (eventTimestamps.length > 0 && now - eventTimestamps[0] > 10000) {
        eventTimestamps.shift();
      }
      if (eventTimestamps.length >= 20) return false;
      eventTimestamps.push(now);
      return true;
    };

    // Join a project room
    socket.on('join_project', async (projectId, acknowledge) => {
      try {
        if (!checkRateLimit()) {
          const result = { ok: false, message: 'Too many requests, please slow down.' };
          if (typeof acknowledge === 'function') acknowledge(result);
          return;
        }
        if (!(await canAccessProject(socket.user, projectId))) {
          const result = { ok: false, message: 'Only team members can join this project chat' };
          socket.emit('project_error', { message: result.message });
          if (typeof acknowledge === 'function') acknowledge(result);
          return;
        }
        socket.join(projectId);
        if (typeof acknowledge === 'function') acknowledge({ ok: true });
        console.log(`Socket ${socket.id} joined project room: ${projectId}`);
      } catch (err) {
        console.error('Error handling join_project:', err);
        if (typeof acknowledge === 'function') acknowledge({ ok: false, message: 'Failed to join project room' });
      }
    });

    // Handle new message
    socket.on('send_message', async (data, acknowledge) => {
      try {
        if (!checkRateLimit()) {
          if (typeof acknowledge === 'function') acknowledge({ ok: false, message: 'Rate limit exceeded. Slow down.' });
          return;
        }
        if (socket.user?.isDemo) {
          if (typeof acknowledge === 'function') {
            acknowledge({ ok: false, message: 'Demo Mode is read-only. Sign in to send team messages.' });
          }
          return;
        }
        const { projectId } = data || {};
        const text = typeof data?.text === 'string' ? data.text.trim().slice(0, 2000) : '';
        if (!text) {
          if (typeof acknowledge === 'function') acknowledge({ ok: false, message: 'Message cannot be empty' });
          return;
        }
        if (!(await canAccessProject(socket.user, projectId))) {
          const result = { ok: false, message: 'Only team members can send messages' };
          socket.emit('project_error', { message: result.message });
          if (typeof acknowledge === 'function') acknowledge(result);
          return;
        }

        // Save to DB using authenticated user data, not client payload
        const message = await ProjectMessage.create({
          project: projectId,
          sender: socket.user._id,
          senderName: socket.user.name,
          senderAvatar: socket.user.profilePhoto || '',
          text
        });

        // Broadcast to room
        io.to(projectId).emit('receive_message', message);
        if (typeof acknowledge === 'function') acknowledge({ ok: true, messageId: message._id });
      } catch (err) {
        console.error('Error handling send_message:', err);
        if (typeof acknowledge === 'function') acknowledge({ ok: false, message: 'Failed to send message' });
      }
    });

    // Join the live game lobby room for real-time room sharing
    socket.on('join_game_lobby', () => {
      socket.join('game_lobby');
    });

    socket.on('leave_game_lobby', () => {
      socket.leave('game_lobby');
    });

    socket.on('disconnect', () => {
      console.log(`User ${socket.user?.name} disconnected: ${socket.id}`);
    });
  });
};
