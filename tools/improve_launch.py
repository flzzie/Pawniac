"""One-time Improve beta announcement. Run only from the deployment workflow."""
import json
import os
import re
import smtplib
import ssl
import time
from email.message import EmailMessage
from hashlib import sha256
from urllib.request import urlopen

SITE = 'https://pawniac.fun'
DB = 'https://anythingchess-46f24-default-rtdb.firebaseio.com'


def recipients(rows, cutoff):
    players, emails = {}, set()
    skipped = 0
    for key, row in rows.items():
        if not isinstance(row, dict) or not isinstance(row.get('ts'), (int, float)) or not 0 < row['ts'] <= cutoff:
            skipped += 1
            continue
        if ('username' in row) == ('email' in row):
            skipped += 1
            continue
        user = row.get('username', '')
        address = str(row.get('email', '')).lower()
        if isinstance(user, str) and re.fullmatch(r'[a-zA-Z0-9_]{3,20}', user) and key == 'u_' + user.lower():
            players[user.lower()] = user
        elif (len(address) <= 254 and re.fullmatch(r"[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+", address)
              and key == re.sub(r'[#$\[\]/]', '_', address.replace('.', ','))):
            emails.add(address)
        else:
            skipped += 1
    return players.values(), emails, skipped


def deliver(ref, send):
    # Never automatically retry a message that SMTP might already have accepted.
    class Claimed(Exception):
        pass

    def claim(old):
        if old is not None:
            raise Claimed(old)
        return 'pending'

    try:
        ref.transaction(claim)
    except Claimed as exc:
        return exc.args[0] == 'sent'
    try:
        send()
        ref.set('sent')
        return True
    except Exception:
        return False  # SMTP exceptions can contain addresses. Keep them out of logs.


def email(client, sender, address):
    msg = EmailMessage()
    msg['From'] = sender
    msg['To'] = address
    msg['Subject'] = 'Pawniac Improve is now in public beta'
    msg.set_content('You asked us to let you know when Improve was ready. It’s now open to everyone.\n\n'
                    'Take a free Check-Up, get a daily training plan and find practice partners.\n\n'
                    'Try Improve at ' + SITE + '/improve/\n\nThe Pawniac team\n'
                    'This is the only email you’ll receive from this signup.')
    client.send_message(msg)


def main():
    import firebase_admin
    from firebase_admin import credentials, db
    for path, marker in [('/improve/', b'Improve public beta'), ('/js/script_68.js', b'Public beta')]:
        with urlopen(SITE + path, timeout=20) as response:
            if marker not in response.read():
                raise SystemExit('Public beta is not visible yet. Retry deployment after cache refresh.')
    firebase_admin.initialize_app(credentials.Certificate(json.loads(os.environ['FIREBASE_SERVICE_ACCOUNT'])),
                                  {'databaseURL': DB})
    ledger = db.reference('privateLaunch/improveBeta')
    cutoff = ledger.child('cutoff').transaction(lambda old: old or int(time.time()*1000))
    players, emails, skipped = recipients(db.reference('hb/notify').get() or {}, cutoff)
    print(f'Players: {len(players)}, email signups: {len(emails)}, skipped: {skipped}')
    failures = 0
    for user in players:
        def announce():
            db.reference('hb/notif/' + user + '/improve_beta').set({
                't': 'info', 'l': 'improve', 'from': 'Pawniac', 'ts': {'.sv': 'timestamp'},
                'x': 'Improve is live! Tap to start your free Check-Up.'})
        failures += not deliver(ledger.child('players/' + user), announce)
    if os.getenv('IMPROVE_BELL_ONLY') == 'true':
        print('In-app only. No email will be sent.')
        emails = set()
    if emails:
        sender = os.environ['SMTP_USER']
        with smtplib.SMTP_SSL(os.environ['SMTP_HOST'], 465, context=ssl.create_default_context(), timeout=30) as client:
            client.login(sender, os.environ['SMTP_PASSWORD'])
            for address in sorted(emails):
                key = sha256(address.encode()).hexdigest()
                failures += not deliver(ledger.child('mail/' + key), lambda: email(client, sender, address))
    if failures:
        raise SystemExit(f'{failures} pending deliveries. Check provider records before retrying.')


if __name__ == '__main__':
    main()
