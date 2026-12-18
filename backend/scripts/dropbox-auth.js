// One-time helper: turns the permission you give in the browser into a long-lived
// refresh token that the website uses to reach your Dropbox.
//   node scripts/dropbox-auth.js

const readline = require("readline/promises");
const { stdin: input, stdout: output } = require("node:process");

async function main() {
  const rl = readline.createInterface({ input, output });

  console.log("Dropbox authorisation helper\n");

  const appKey = (await rl.question("App key: ")).trim();
  const appSecret = (await rl.question("App secret: ")).trim();

  const url =
    "https://www.dropbox.com/oauth2/authorize" +
    `?client_id=${encodeURIComponent(appKey)}&response_type=code&token_access_type=offline`;

  console.log("\n1) Open this link in your browser, sign in to YOUR Dropbox and click Allow:\n");
  console.log(url);

  const code = (await rl.question("\n2) Paste the access code shown by Dropbox here: ")).trim();
  rl.close();

  const basic = Buffer.from(`${appKey}:${appSecret}`).toString("base64");

  const response = await fetch("https://api.dropboxapi.com/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ code, grant_type: "authorization_code" }),
  });

  const data = await response.json();

  if (!response.ok) {
    console.error("\nDropbox refused the request:", data);
    process.exit(1);
  }

  const scopes = String(data.scope || "");
  console.log("\nGranted permissions:", scopes);

  if (!scopes.includes("files.content.write") || !scopes.includes("files.content.read")) {
    console.error(
      "\nThe app is missing files.content.read / files.content.write.\n" +
        "Enable both on the app's Permissions tab, click Submit, then run this helper again.",
    );
    process.exit(1);
  }

  console.log("\nAdd these three lines to backend/.env (and to Render > Environment):\n");
  console.log(`DROPBOX_APP_KEY=${appKey}`);
  console.log(`DROPBOX_APP_SECRET=${appSecret}`);
  console.log(`DROPBOX_REFRESH_TOKEN=${data.refresh_token}`);
  console.log("\nTreat them like passwords. Clear this terminal window when you are done.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
