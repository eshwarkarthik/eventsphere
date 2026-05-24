const jwt = require('jsonwebtoken')

const JWT_SECRET = 'MY_SECRET_KEY'

const authenticationToken = (
  request,
  response,
  next,
) => {
  const authHeader = request.headers.authorization

  if (authHeader === undefined) {
    return response.status(401).json({
      error: 'Invalid JWT Token',
    })
  }

  const jwtToken = authHeader.split(' ')[1]

  jwt.verify(jwtToken, JWT_SECRET, (error, payload) => {
    if (error) {
      return response.status(401).json({
        error: 'Invalid JWT Token',
      })
    }

    request.user = payload
    next()
  })
}

module.exports = authenticationToken