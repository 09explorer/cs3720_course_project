# VEX Autonomous Path Planner

An Expo SDK 58 app with account registration, login, and private saved paths.

## Run locally

1. Start the [FastAPI backend](../backend/README.md). For a physical device or
   Android emulator, bind the server with `uvicorn main:app --host 0.0.0.0 --port 8000`
   from the backend directory with its virtual environment active.
2. With Node.js 24, install and configure the app from `frontend/`.

   ```sh
   npm ci
   cp .env.example .env
   ```

3. Set `EXPO_PUBLIC_API_URL` in `.env` to the backend base URL. Use
   `http://localhost:8000` in the iOS Simulator, `http://10.0.2.2:8000` in the
   Android Emulator, your computer's LAN address on a physical device, or the
   deployed HTTPS URL. Restart Expo after changing the URL.
4. Run `npx expo start` and open the app in an SDK 58-compatible client.

Create an account, open **New Route**, add points, and use the save icon.
**Import Route** lists paths for the signed-in account and lets you reopen or
delete them. Saving an opened path updates it. **Settings** shows the current
account and lets you log out. Native sessions persist in SecureStore. Paths
previously saved only on the device stay in the original local storage.

The web build requires `react-native-web`. Web sessions are held in memory
and end when the page reloads.
