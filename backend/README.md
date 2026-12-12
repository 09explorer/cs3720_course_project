# VEX Robotics Path Planner backend

Run the following from the repository root with Python 3.11 or later.

```sh
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
python -c 'import secrets; print(secrets.token_urlsafe(48))'
```

In `.env`, set `MONGODB_URI` to your MongoDB Atlas connection string and set
`JWT_SECRET` to the generated value. Allow your machine's IP in Atlas Network
Access. The Atlas database user needs permission to read and write to
`cs3720db` and create indexes. Startup creates the indexes for `final_users`
and `final_paths`.

```sh
uvicorn main:app --reload
```

Visit [API docs](http://127.0.0.1:8000/docs) to register or log in. Enter the
returned `access_token` in Swagger's **Authorize** dialog to call `GET /auth/me`
or the path endpoints. Paths are private to their owner. To fetch a path from
another computer, log in and send `Authorization: Bearer <token>` to
`GET /paths/{id}`.

For Render, set the root directory to `backend`, install with
`pip install -r requirements.txt`, and start with
`uvicorn main:app --host 0.0.0.0 --port $PORT`. Set the same environment
variables in Render and allow its outbound IPs in Atlas Network Access.
