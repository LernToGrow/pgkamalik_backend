module.exports = (req, res, next) => {
  if (req.user?.role !== 'superadmin')
    return res.status(403).json({ message: 'Superadmin access only' });
  next();
};
