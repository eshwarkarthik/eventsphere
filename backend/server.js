const express = require('express')
const cors = require('cors')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')

const {initializeDB} = require('./db')
const authenticationToken = require('./middleware/authentication')
const authorizeRoles = require('./middleware/roleMiddleware')

const app = express()

app.use(cors())
app.use(express.json())

const PORT = 5000
let db = null

const JWT_SECRET = 'MY_SECRET_KEY'

const startServer = async () => {
  try {
    db = await initializeDB()

    // Home Route
    app.get('/', (request, response) => {
      response.send('EventSphere Backend Running')
    })

    // Register API
    app.post('/api/register', async (request, response) => {
      try {
        const {name, email, password, role} = request.body

        if (!name || !email || !password || !role) {
          return response.status(400).json({
            error: 'All fields are required',
          })
        }

        const checkUserQuery = `
          SELECT * FROM users
          WHERE email = ?
        `

        const existingUser = await db.get(checkUserQuery, [email])

        if (existingUser) {
          return response.status(400).json({
            error: 'User already exists',
          })
        }

        const hashedPassword = await bcrypt.hash(password, 10)

        const createUserQuery = `
          INSERT INTO users(name, email, password, role)
          VALUES (?, ?, ?, ?)
        `

        await db.run(createUserQuery, [
          name,
          email,
          hashedPassword,
          role,
        ])

        response.status(201).json({
          message: 'User Registered Successfully',
        })
      } catch (error) {
        response.status(500).json({
          error: error.message,
        })
      }
    })

    // Login API
    app.post('/api/login', async (request, response) => {
      try {
        const {email, password} = request.body

        if (!email || !password) {
          return response.status(400).json({
            error: 'Email and Password required',
          })
        }

        const getUserQuery = `
          SELECT * FROM users
          WHERE email = ?
        `

        const user = await db.get(getUserQuery, [email])

        if (!user) {
          return response.status(400).json({
            error: 'Invalid User',
          })
        }

        const isPasswordMatched = await bcrypt.compare(
          password,
          user.password,
        )

        if (!isPasswordMatched) {
          return response.status(400).json({
            error: 'Invalid Password',
          })
        }

        const payload = {
          id: user.id,
          role: user.role,
          email: user.email,
        }

        const jwtToken = jwt.sign(payload, JWT_SECRET)

        response.json({
          jwtToken,
          role: user.role,
        })
      } catch (error) {
        response.status(500).json({
          error: error.message,
        })
      }
    })

    // Profile API
    app.get(
      '/api/profile',
      authenticationToken,
      async (request, response) => {
        response.json({
          message: 'Protected Route Accessed',
          user: request.user,
        })
      },
    )

    // Create Event API
    app.post(
      '/api/events',
      authenticationToken,
      authorizeRoles('organizer', 'admin'),
      async (request, response) => {
        try {
          const {
            title,
            description,
            venue,
            date,
            time,
            capacity,
            ticketPrice,
          } = request.body

          if (
            !title ||
            !venue ||
            !date ||
            !time ||
            !capacity ||
            !ticketPrice
          ) {
            return response.status(400).json({
              error: 'All required fields are needed',
            })
          }

          const organizerId = request.user.id

          const createEventQuery = `
            INSERT INTO events (
              title,
              description,
              venue,
              date,
              time,
              capacity,
              available_seats,
              ticket_price,
              organizer_id
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `

          await db.run(createEventQuery, [
            title,
            description,
            venue,
            date,
            time,
            capacity,
            capacity,
            ticketPrice,
            organizerId,
          ])

          response.status(201).json({
            message: 'Event Created Successfully',
          })
        } catch (error) {
          response.status(500).json({
            error: error.message,
          })
        }
      },
    )

    // Get All Events API
    app.get('/api/events', async (request, response) => {
      try {
        const getEventsQuery = `
          SELECT * FROM events
          ORDER BY id DESC
        `

        const events = await db.all(getEventsQuery)

        response.json(events)
      } catch (error) {
        response.status(500).json({
          error: error.message,
        })
      }
    })

    // Book Ticket API
    app.post(
      '/api/tickets',
      authenticationToken,
      async (request, response) => {
        try {
          const {eventId} = request.body
          const userId = request.user.id

          const getEventQuery = `
            SELECT * FROM events
            WHERE id = ?
          `

          const event = await db.get(getEventQuery, [eventId])

          if (!event) {
            return response.status(404).json({
              error: 'Event not found',
            })
          }

          if (event.available_seats <= 0) {
            return response.status(400).json({
              error: 'Event Fully Booked',
            })
          }

          const ticketId =
            'TICKET_' + Math.random().toString(36).slice(2, 10)

          const createTicketQuery = `
            INSERT INTO tickets (
              user_id,
              event_id,
              ticket_id
            )
            VALUES (?, ?, ?)
          `

          await db.run(createTicketQuery, [
            userId,
            eventId,
            ticketId,
          ])

          const updateSeatsQuery = `
            UPDATE events
            SET available_seats = available_seats - 1
            WHERE id = ?
          `

          await db.run(updateSeatsQuery, [eventId])

          response.status(201).json({
            message: 'Ticket Booked Successfully',
            ticketId,
          })
        } catch (error) {
          response.status(500).json({
            error: error.message,
          })
        }
      },
    )

    // Dashboard Summary API
    app.get('/api/dashboard/summary', async (request, response) => {
      try {
        const totalEventsQuery = `
          SELECT COUNT(*) AS totalEvents
          FROM events
        `

        const totalTicketsQuery = `
          SELECT COUNT(*) AS totalTicketsSold
          FROM tickets
          WHERE booking_status = 'Confirmed'
        `

        const revenueQuery = `
          SELECT SUM(events.ticket_price) AS totalRevenue
          FROM tickets
          JOIN events
          ON tickets.event_id = events.id
          WHERE tickets.booking_status = 'Confirmed'
        `

        const upcomingEventsQuery = `
          SELECT COUNT(*) AS upcomingEvents
          FROM events
          WHERE status = 'Upcoming'
        `

        const totalEvents = await db.get(totalEventsQuery)
        const totalTicketsSold = await db.get(totalTicketsQuery)
        const totalRevenue = await db.get(revenueQuery)
        const upcomingEvents = await db.get(upcomingEventsQuery)

        response.json({
          totalEvents: totalEvents.totalEvents,
          totalTicketsSold:
            totalTicketsSold.totalTicketsSold || 0,
          totalRevenue:
            totalRevenue.totalRevenue || 0,
          upcomingEvents:
            upcomingEvents.upcomingEvents || 0,
        })
      } catch (error) {
        response.status(500).json({
          error: error.message,
        })
      }
    })

    app.listen(PORT, () => {
      console.log(
        `Server Running at http://localhost:${PORT}`,
      )
    })
  } catch (error) {
    console.log(error.message)
  }
}

startServer()