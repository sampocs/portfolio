# Portfolio

Sam's portfolio tracker: a FastAPI backend in `backend/` (deployed on Railway), the Expo phone app in
`frontend/mobile/`, a Streamlit desktop app in `frontend/desktop/`, and a Google Sheet script in `sheets/`. See
`README.md` for setup and `MAC_FOOTPRINT.md` for what the project installs on the Mac.

## Auth

- The phone app signs in only with Apple, or continues as a guest, which shows demo data. It never asks for or sends
  the access key.
- Apple sign-in is limited to the Apple user ids in `APPLE_ALLOWED_SUBS` on Railway (portfolio-backend, production).
  When it is empty, nobody can sign in. A refused sign-in logs its id ("Refused Apple sign-in for sub ..."), which is
  how to add a new account. Keep the ids themselves out of the repo.
- The Google Sheet (`sheets/Portfolio.gs`) and the desktop app authenticate with the access key, `FASTAPI_SECRET`, as
  a bearer token. Any auth change has to keep that path working.
