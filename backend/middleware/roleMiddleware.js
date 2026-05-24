const authorizeRoles = (...roles) => {
  return (request, response, next) => {
    const userRole = request.user.role

    if (!roles.includes(userRole)) {
      return response.status(403).json({
        error: 'Access Denied',
      })
    }

    next()
  }
}

module.exports = authorizeRoles