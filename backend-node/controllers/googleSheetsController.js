const crypto = require("crypto");
const { google } = require("googleapis");
const { createOAuth2Client, GOOGLE_SHEETS_SCOPE } = require("../config/googleOAuth");
const GoogleConnection = require("../models/GoogleConnection");
const GoogleOAuthState = require("../models/GoogleOAuthState");
const { buildReportExport, REPORT_TYPES } = require("../utils/reportExport");
const { encryptToken, decryptToken } = require("../utils/tokenEncryption");

const STATE_COOKIE_NAME = "hg_google_oauth_state";
const STATE_EXPIRATION_MINUTES = 10;

// Only allow Home Gig frontend origins.
const getAllowedFrontendOrigins = () => {
  return [
    "http://localhost:4200",
    "http://localhost:8085",
    process.env.CLIENT_URL
  ]
    .filter(Boolean)
    .map((origin) => {
      try {
        return new URL(origin).origin;
      } catch {
        return null;
      }
    })
    .filter(Boolean);
};

// Cookie settings differ between local development and production.
const getStateCookieOptions = () => {
  const isProduction = process.env.NODE_ENV === "production";

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/api/google-sheets/callback",
    maxAge: STATE_EXPIRATION_MINUTES * 60 * 1000
  };
};

// Read a cookie without requiring an additional package.
const getCookieValue = (req, name) => {
  const cookies = (req.headers.cookie || "").split(";");

  const cookie = cookies.find((item) =>
    item.trim().startsWith(`${name}=`)
  );

  return cookie
    ? cookie.trim().substring(name.length + 1)
    : null;
};

// Compare state values safely.
const safelyCompareState = (first, second) => {
  const firstBuffer = Buffer.from(first);
  const secondBuffer = Buffer.from(second);

  return (
    firstBuffer.length === secondBuffer.length &&
    crypto.timingSafeEqual(firstBuffer, secondBuffer)
  );
};

// Hash the state before storing it in MongoDB.
const hashState = (state) => {
  return crypto
    .createHash("sha256")
    .update(state)
    .digest("hex");
};

// Return the user to the Reports page.
const redirectToReports = (res, frontendOrigin, status) => {
  const redirectUrl = new URL("/reports", frontendOrigin);

  redirectUrl.searchParams.set("googleConnection", status);

  return res.redirect(redirectUrl.toString());
};

// Generate a descriptive spreadsheet title for the selected report.
const buildSpreadsheetTitle = (reportType, startDate, endDate) => {
  const baseTitle = `Home Gig ${reportType}`;

  if (startDate && endDate) {
    return `${baseTitle} ${startDate} to ${endDate}`;
  }

  if (startDate) {
    return `${baseTitle} from ${startDate}`;
  }

  if (endDate) {
    return `${baseTitle} through ${endDate}`;
  }

  return baseTitle;
};

// --------------------------------------------------
// START GOOGLE AUTHORIZATION
// POST /api/google-sheets/connect
// --------------------------------------------------

const startGoogleAuthorization = async (req, res) => {
  try {
    const frontendOrigin = req.get("origin");

    const allowedOrigins = getAllowedFrontendOrigins();

    if (
      !frontendOrigin ||
      !allowedOrigins.includes(frontendOrigin)
    ) {
      return res.status(403).json({
        message: "Unauthorized frontend origin."
      });
    }

    const oauth2Client = createOAuth2Client();

    // Generate a unique, unpredictable state value.
    const state = crypto.randomBytes(32).toString("hex");

    const stateHash = hashState(state);

    // Remove any previous unfinished authorization attempts.
    await GoogleOAuthState.deleteMany({
      userId: req.user._id
    });

    // Save the temporary authorization state.
    await GoogleOAuthState.create({
      stateHash,
      userId: req.user._id,
      frontendOrigin,
      expiresAt: new Date(
        Date.now() + STATE_EXPIRATION_MINUTES * 60 * 1000
      )
    });

    // Store the original state in an HTTP-only browser cookie.
    res.cookie(
      STATE_COOKIE_NAME,
      state,
      getStateCookieOptions()
    );

    // Generate Google's authorization URL.
    const authorizationUrl = oauth2Client.generateAuthUrl({
      access_type: "offline",
      scope: [GOOGLE_SHEETS_SCOPE],
      include_granted_scopes: true,
      prompt: "consent",
      state
    });

    res.status(200).json({
      authorizationUrl
    });

  } catch (error) {
    console.error(
      "Google authorization initialization failed:",
      error.message
    );

    res.status(500).json({
      message: "Unable to start Google authorization."
    });
  }
};

// --------------------------------------------------
// HANDLE GOOGLE OAUTH CALLBACK
// GET /api/google-sheets/callback
// --------------------------------------------------

const handleGoogleCallback = async (req, res) => {
  let frontendOrigin = null;

  try {
    const state = req.query.state;

    const cookieState = getCookieValue(
      req,
      STATE_COOKIE_NAME
    );

    res.clearCookie(
      STATE_COOKIE_NAME,
      getStateCookieOptions()
    );

    // Verify the state returned by Google.
    if (
      typeof state !== "string" ||
      !cookieState ||
      !safelyCompareState(state, cookieState)
    ) {
      return res.status(400).send(
        "Google authorization state validation failed."
      );
    }

    // Retrieve and consume the one-time state record.
    const stateRecord = await GoogleOAuthState.findOneAndDelete({
      stateHash: hashState(state)
    });

    if (
      !stateRecord ||
      stateRecord.expiresAt.getTime() <= Date.now()
    ) {
      return res.status(400).send(
        "Google authorization session expired. Please try again."
      );
    }

    frontendOrigin = stateRecord.frontendOrigin;

    // Handle authorization cancellation or denial.
    if (req.query.error) {
      return redirectToReports(
        res,
        frontendOrigin,
        "cancelled"
      );
    }

    const code = req.query.code;

    if (typeof code !== "string" || !code) {
      return redirectToReports(
        res,
        frontendOrigin,
        "error"
      );
    }

    // Exchange Google's authorization code for tokens.
    const oauth2Client = createOAuth2Client();

    const { tokens } = await oauth2Client.getToken(code);

    // Check whether this user already has a Google connection.
    const existingConnection = await GoogleConnection.findOne({
      userId: stateRecord.userId
    });

    const updateData = {
      userId: stateRecord.userId,
      scope: tokens.scope || GOOGLE_SHEETS_SCOPE,
      connectedAt: new Date()
    };

    // Encrypt a newly issued refresh token.
    if (tokens.refresh_token) {
      const encryptedData = encryptToken(
        tokens.refresh_token
      );

      updateData.refreshTokenEncrypted =
        encryptedData.encrypted;

      updateData.refreshTokenIv =
        encryptedData.iv;

      updateData.refreshTokenAuthTag =
        encryptedData.authTag;

    } else if (!existingConnection) {
      throw new Error(
        "Google did not return a refresh token. Please reconnect and grant offline access."
      );
    }

    // Save the connection without overwriting an existing
    // refresh token when Google does not return a new one.
    await GoogleConnection.findOneAndUpdate(
      { userId: stateRecord.userId },
      { $set: updateData },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true
      }
    );

    return redirectToReports(
      res,
      frontendOrigin,
      "connected"
    );

  } catch (error) {
    console.error(
      "Google OAuth callback failed:",
      error.message
    );

    if (frontendOrigin) {
      return redirectToReports(
        res,
        frontendOrigin,
        "error"
      );
    }

    res.status(500).send(
      "Unable to complete Google authorization."
    );
  }
};

// --------------------------------------------------
// CHECK GOOGLE CONNECTION STATUS
// GET /api/google-sheets/status
// --------------------------------------------------

const getGoogleConnectionStatus = async (req, res) => {
  try {
    const connection = await GoogleConnection.findOne({
      userId: req.user._id
    }).select("connectedAt scope");

    res.status(200).json({
      connected: Boolean(connection),
      connectedAt: connection?.connectedAt || null,
      scope: connection?.scope || null
    });

  } catch (error) {
    console.error(
      "Google connection status check failed:",
      error.message
    );

    res.status(500).json({
      message: "Unable to retrieve Google connection status."
    });
  }
};


// --------------------------------------------------
// CREATE GOOGLE SHEETS SPREADSHEET
// POST /api/google-sheets/export
// --------------------------------------------------

const createGoogleSpreadsheet = async (req, res) => {
  try {
    const { reportType, startDate, endDate } = req.body || {};

    // Build the selected report using the shared CSV/Google Sheets logic.
    let report;

    try {
      report = await buildReportExport({
        ownerId: req.user._id,
        reportType,
        startDate,
        endDate
      });
    } catch (error) {
      if (
        error.message === "Invalid report type." ||
        error.message === "Invalid start or end date." ||
        error.message === "Start date must be on or before end date."
      ) {
        return res.status(400).json({
          message: error.message
        });
      }

      throw error;
    }

    // Retrieve the user's saved Google connection.
    // The refresh token fields are normally hidden by the model.
    const connection = await GoogleConnection.findOne({
      userId: req.user._id
    }).select(
      "+refreshTokenEncrypted +refreshTokenIv +refreshTokenAuthTag"
    );

    if (!connection) {
      return res.status(400).json({
        message: "Connect your Google account before exporting."
      });
    }

    // Decrypt the saved Google refresh token.
    const refreshToken = decryptToken(
      connection.refreshTokenEncrypted,
      connection.refreshTokenIv,
      connection.refreshTokenAuthTag
    );

    // Authenticate with Google using the refresh token.
    const oauth2Client = createOAuth2Client();

    oauth2Client.setCredentials({
      refresh_token: refreshToken
    });

    // Create the Google Sheets API client.
    const sheets = google.sheets({
      version: "v4",
      auth: oauth2Client
    });

    // Prepare spreadsheet information.
    const generatedAt = new Date().toISOString();   

    const spreadsheetTitle = buildSpreadsheetTitle(
      report.reportType,
      startDate,
      endDate
    );
    
    // Choose a worksheet name based on the selected report.
    let sheetName = "Orders & Payments";

    if (report.reportType === REPORT_TYPES.QUICK_SALES) {
      sheetName = "Quick Sales";
    } else if (report.reportType === REPORT_TYPES.COMBINED) {
      sheetName = "Orders and Quick Sales";
    }

    // Create a new Google Sheets spreadsheet.
    const spreadsheetResponse = await sheets.spreadsheets.create({
      requestBody: {
        properties: {
          title: spreadsheetTitle
        },
        sheets: [
          {
            properties: {
              title: sheetName
            }
          }
        ]
      }
    });

    const spreadsheetId =
      spreadsheetResponse.data.spreadsheetId;

    const spreadsheetUrl =
      spreadsheetResponse.data.spreadsheetUrl;

    if (!spreadsheetId || !spreadsheetUrl) {
      throw new Error(
        "Google did not return a valid spreadsheet ID or URL."
      );
    }

    // Populate the spreadsheet with order information.
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'${sheetName}'!A1`,
      valueInputOption: "RAW",
      requestBody: {
        values: report.rows
      }
    });

    // Return the spreadsheet information to Angular.
    res.status(201).json({
      message: "Google Sheets spreadsheet created successfully.",
      spreadsheetId,
      spreadsheetUrl,
      spreadsheetTitle,
      reportType: report.reportType,
      orderCount: report.orderCount,
      quickSaleCount: report.quickSaleCount,
      quickSaleLineItemCount: report.quickSaleLineItemCount,
      generatedAt
    });

  } catch (error) {
    console.error(
      "Google Sheets spreadsheet creation failed:",
      error.message
    );

    // A revoked Google refresh token requires reconnection.
    // Use 409 rather than 401 so the Home Gig authentication
    // interceptor does not mistake this for an expired JWT.
    if (error.response?.data?.error === "invalid_grant") {
      return res.status(409).json({
        message:
          "Your Google authorization has expired or been revoked. Please reconnect your Google account."
      });
    }

    res.status(500).json({
      message: "Failed to create Google Sheets spreadsheet."
    });
  }
};

module.exports = {
  startGoogleAuthorization,
  handleGoogleCallback,
  getGoogleConnectionStatus,
  createGoogleSpreadsheet
};
