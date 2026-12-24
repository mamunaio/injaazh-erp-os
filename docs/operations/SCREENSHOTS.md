# Work timer screenshots

While the work timer runs, the browser takes a picture of the shared screen at a random moment
every 4 to 6 minutes, and one each time work begins (start, resume) and ends (pause, stop). MongoDB only holds the facts about a picture (whose, when, which stretch of
work). The picture itself goes to a separate S3-compatible storage. Without storage settings the
timer works as before and takes no pictures.

- **Who sees them:** the person and the owner. The bucket is private, and the app never gives out a
  storage link: every picture goes through `/api/work-timer/pictures/<id>`, which checks who asks.
- **How long:** 30 days (`PICTURE_KEEP_DAYS`). The app deletes older ones during normal use. Add the
  lifecycle rule below as a second net.
- **Deleting one:** people can delete their own. The minutes it stands for go off their time, and
  the owner sees that a picture was deleted.
- **The small window:** starting opens `/timer-screen` in a window of its own. It holds the shared
  screen and takes the pictures, so the ERP can be reloaded and closed. The browser ends a sharing
  with the page that asked for it, so that window has to stay open; minimised is fine. It closes with
  the timer and when the person signs out. Where the browser blocks it, the ERP tab shares the screen
  itself and has to ask again after a reload.
- **Start and stop:** the timer starts or resumes only once a picture is saved, so only in Chrome or
  Edge on a computer with "Entire screen" shared. Pause and stop save one first while the
  screen is shared, and never ask for the screen themselves. When it is not shared any more (the
  small window was closed), on a phone, or when the picture is not saved within 8 seconds, they work without it, and
  the owner sees that the last picture is missing and why. Nobody loses time or has to wait.
- **Popup:** each picture shows a small popup with a delete button, over other apps as a notification
  of the system when the person allowed that.

## Setting up Backblaze B2

1. Create a bucket: **Files in Bucket are: Private**, encryption on, object lock off.
2. In the bucket's **Lifecycle Settings** choose custom rules: file path empty, days till hide `31`,
   days till delete `1`.
3. **Application Keys → Add a New Application Key**: allow access to this bucket only, type
   *Read and Write*. The key is shown once.
4. Add these to the host's environment (and to `.env.local` where the ERP runs locally), then deploy
   again:

| Name | Value |
| --- | --- |
| `SCREENSHOT_S3_ENDPOINT` | the bucket's *Endpoint*, like `https://s3.us-west-004.backblazeb2.com` |
| `SCREENSHOT_S3_BUCKET` | the bucket's name |
| `SCREENSHOT_S3_KEY_ID` | `keyID` |
| `SCREENSHOT_S3_SECRET` | `applicationKey` |

Other S3-compatible storage works with the same four values. `SCREENSHOT_S3_REGION` is only needed
when the region is not part of the endpoint (Cloudflare R2, Backblaze, Wasabi and AWS are recognised).

Never put these values in the repository, it is public.
