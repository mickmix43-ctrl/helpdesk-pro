// Quick test of the Dropbox settings in backend/.env:
// uploads a tiny file, downloads it again, deletes it.
//   node scripts/dropbox-check.js   (run it from the backend folder)

require("dotenv").config();

const dropbox = require("../services/dropbox");

async function main() {
  if (!dropbox.isConfigured()) {
    console.error(
      "Missing values: DROPBOX_APP_KEY, DROPBOX_APP_SECRET and DROPBOX_REFRESH_TOKEN must all be in backend/.env",
    );
    process.exit(1);
  }

  const path = `/healthcheck/${Date.now()}.txt`;
  const content = Buffer.from("HelpDesk Pro Dropbox check");

  console.log("1/3 Uploading a test file ...");
  await dropbox.uploadFile(path, content);

  console.log("2/3 Downloading it again ...");
  const back = await dropbox.downloadFile(path);

  if (back.toString() !== content.toString()) {
    throw new Error("The downloaded file does not match what was uploaded");
  }

  console.log("3/3 Removing the test file ...");
  await dropbox.deleteFile(path);

  console.log("\nOK: Dropbox is connected. Attachments will appear in Dropbox > Apps > <your app name>.");
}

main().catch((error) => {
  console.error("\nFAILED:", error.message);
  if (error.status) console.error("HTTP status:", error.status);
  if (error.detail) console.error("Dropbox says:", error.detail);
  process.exit(1);
});
