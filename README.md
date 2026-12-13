# tagback

made by angel patino.

tagback is a lost and found website. you add your stuff, print a qr tag for each item, and if someone finds it they scan the tag and leave you a report.

![home page](docs/screenshots/home.png)

## features

- sign up, log in, and log out. your name shows at the top when you're logged in
- add, view, edit, and delete your items
- add a photo to each item
- mark an item as safe or lost
- search your items
- print a qr tag, or type the tag code on the home page
- finders log in and leave a report
- read your reports and mark them retrieved or dismissed
- a red badge shows how many new reports you have, and a popup shows up within 20 seconds of a new one without refreshing

built with node.js, express, pug, mysql, css, and javascript.

## where each requirement is

| requirement | where to look |
|---|---|
| database | `sql/schema.sql` (users, items, reports) and `db.js` |
| css and javascript | `public/css/style.css` and `public/js/app.js` |
| at least 6 pages | home, about, register, log in, your items, item, add/edit item, tag, report form, found reports |
| pages only for logged in users | `app.use("/items", checklogin)` and `app.use("/reports", checklogin)` in `server.js` |
| create, read, update, delete | the `/items` routes in `server.js` |
| your name when logged in | "signed in as" in `views/layout.pug` |
| logged in until the browser closes | the session cookie has no maxAge so the browser deletes it when it closes |
| log out | the log out button in the header |

the tag page (`/tag/...`) is public on purpose so a finder can see it. it only shows the item name, category, photo, and finder note. it never shows the owner's name, email, or private description.

## setup

you need node.js 20 or newer and mysql 8.

1. run `npm install` in the project folder
2. copy `.env.example` to `.env`
3. in mysql, run this with your own password:

   ```sql
   CREATE DATABASE IF NOT EXISTS tagback;
   CREATE USER 'tagback'@'localhost' IDENTIFIED BY 'pick_a_password';
   GRANT ALL PRIVILEGES ON tagback.* TO 'tagback'@'localhost';
   ```

4. put the same database name, user, and password in `.env`. set `SESSION_SECRET` to any long random text
5. run `npm run db:setup` to make the tables
6. run `npm start` and go to <http://localhost:3000>
7. register an account. the database starts empty

photos get saved in `public/uploads`. `npm run dev` restarts the server when you change code. restarting logs everyone out because sessions are kept in memory.

## trying a tag on a phone

put the phone on the same wifi as the computer. set `BASE_URL` in `.env` to the computer's address (like `http://192.168.1.20:3000`), restart the server, and print the tag again. to test the finder side on one computer, open the tag page in a private window and log in as a second account.

## video

[project walkthrough](walkthrough.mp4) shows creating, reading, updating, and deleting an item, and that a logged out user can't get to those pages.
