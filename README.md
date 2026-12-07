# EscoMusic

Every month each class at my school, ESCO in Torres Vedras, picks one song, and the whole school listens to the list here. Built in plain HTML, CSS and JavaScript on Firebase and hosted on Vercel.

**Live:** [escomusic.vercel.app](https://escomusic.vercel.app) · the site is in Portuguese · used by the school in November 2026: 14 songs from classes and teachers

<p>
  <img src="docs/home.jpg" alt="The November page: the song covers in an arc above the word Novembro and the line 14 songs chosen by the classes of ESCO" width="72%">
  <img src="docs/mobile.jpg" alt="The same page on a phone" width="24%">
</p>

## What's inside

- **The month's page:** the covers in an arc, the list with each song's class, and a player that plays the songs one after another. Every month has its own colour.
- **The archive:** every past month, with its list.
- **One song per class:** each class has one account, held by its delegate. The delegate sends the class's song for the month and can send a new one if it is rejected.
- **Moderation:** the admin approves songs or rejects them with a reason. The panel has filters, search and an overview of which classes have sent a song this month.
- **YouTube only after consent:** until a visitor accepts, the site does not contact YouTube at all, neither the player nor the covers. The covers are replaced by the month's colour.

<p>
  <img src="docs/consent.jpg" alt="Before consent: coloured tiles instead of covers and a banner asking to accept or refuse YouTube" width="49%">
  <img src="docs/list.jpg" alt="The month's list: song, artist and the class that chose it" width="49%">
</p>

## Built with

- **Markup and style:** HTML, CSS (no framework)
- **Scripts:** JavaScript modules (no build step)
- **Accounts and data:** Firebase Authentication and Cloud Firestore
- **Player:** YouTube IFrame API
- **Hosting:** Vercel

## Running locally

1. Clone the repository

   ```sh
   git clone https://github.com/VK675/EscoMusic.git
   cd EscoMusic
   ```

2. Serve the folder and open [localhost:8000](http://localhost:8000)

   ```sh
   python3 -m http.server
   ```

   Use `localhost`, not `127.0.0.1`: YouTube refuses to play embedded videos on `127.0.0.1`, so the site switches the address by itself.

The site talks to the school's Firebase project. To run it on your own, create a Firebase project, put its config in `firebase.js` and paste `firestore.rules` into the Firestore console. Admins are documents `admins/<UID>`, delegates are `delegates/<UID>` with the class name and id.

## Notes

- **The rules are the real protection.** The page only shows buttons. `firestore.rules` checks every write on the server: a delegate can send a song only for their own class, only for the current month and only for review. A rejection must have a reason. Titles, artists and the YouTube id are checked for type and length.
- **One song per class, by design.** A song's document id is `month_class`, for example `2026-11_gestao`. A second song from the same class in the same month would need the same id, so the database cannot hold it.
- **No sign-up.** Accounts are created by hand in the Firebase console, so no stranger can join and post.
- **Privacy first.** No analytics and no tracking cookies. YouTube is the only third party, it loads only after consent, and consent can be withdrawn on the privacy page, which lists every cookie YouTube sets.
