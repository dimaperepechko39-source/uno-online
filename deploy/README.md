# Розміщення UNO Online на VPS

Ці кроки розраховані на сервер з Ubuntu, де вже працюють інші сайти через **Caddy** (наприклад, Монотопія). Їх нічого не зачепить: УНО працює окремою службою `uno-online` на порту 3100, має свою базу в `~/uno-data` і щодня робить копії бази в `~/uno-backups`.

## 1. DNS

У панелі керування доменом `web.if.ua` додайте запис:

| Тип | Ім'я | Значення |
| --- | --- | --- |
| A | `uno` | IP вашого сервера |

Перевірка: `ping uno.web.if.ua` має показати IP сервера. Іноді запис з'являється не одразу, а протягом години.

## 2. Доступ сервера до репозиторію (лише читання)

На сервері:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/uno_deploy -N "" -C "uno-online deploy"
cat >> ~/.ssh/config <<'CFG'
Host github-uno
  HostName github.com
  User git
  IdentityFile ~/.ssh/uno_deploy
  IdentitiesOnly yes
CFG
cat ~/.ssh/uno_deploy.pub
```

Рядок, що починається з `ssh-ed25519`, — це публічний ключ. Його додають у GitHub → репозиторій → Settings → Deploy keys без права запису. Цей ключ відкриває доступ лише до цього репозиторію і лише на читання.

## 3. Завантаження коду й встановлення

```bash
git clone -b stage-6-release git@github-uno:dimaperepechko39-source/uno-online.git ~/uno-online
cd ~/uno-online
bash deploy/install.sh uno.web.if.ua ваш@email
```

Скрипт:
- перевірить Node.js і вільний порт;
- створить файл налаштувань `~/uno.env` із секретним ключем (його не можна губити й міняти);
- збере сайт;
- запустить службу `uno-online`.

Займе 3–5 хвилин.

## 4. Caddy (HTTPS і адреса)

Допишіть у кінець `/etc/caddy/Caddyfile`:

```
uno.web.if.ua {
	reverse_proxy 127.0.0.1:3100
}
```

Потім виконайте:

```bash
sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
```

Caddy сам отримає сертифікат HTTPS. WebSocket для гри працює без додаткових налаштувань.

## 5. Перший вхід

Зареєструйтеся на https://uno.web.if.ua з тим email, який вказали в `install.sh`. Підтвердьте пошту й увійдіть: ви адміністратор.

Поки не налаштована пошта (SMTP), листи з підтвердженням пишуться в журнал служби. Посилання можна взяти так:

```bash
journalctl -u uno-online -n 50 --no-pager | grep verify-email
```

SMTP можна ввести в адмінці → Системні налаштування.

## Корисні команди

| Що | Команда |
| --- | --- |
| Оновити до нової версії | `cd ~/uno-online && bash deploy/update.sh` |
| Стан служби | `systemctl status uno-online` |
| Журнал | `journalctl -u uno-online -f` |
| Перезапуск | `sudo systemctl restart uno-online` |
| Копії бази | `ls ~/uno-backups` |

**Відновлення з копії:**

```bash
sudo systemctl stop uno-online
cd ~/uno-online/apps/web
set -a; . ~/uno.env; set +a
npx tsx scripts/restore-db.ts ~/uno-backups/uno-db-РРРР-ММ-ДД.tar.gz
sudo systemctl start uno-online
```

Копії лежать на тому самому диску, що й сайт. Час від часу варто завантажувати `~/uno-backups` на свій комп'ютер або в хмару.

## Спільний вхід через web.if.ua

Гравці входять через спільний акаунт web.if.ua (сервіс у репозиторії web-if-ua).
Порядок оновлення: спершу портал, потім гра.

1. На порталі в `~/portal.env` у рядку `SSO_CLIENTS` є запис гри: `uno|<секрет>|https://uno.web.if.ua`
   (секрет: `openssl rand -hex 32`).
2. У `~/uno.env` додайте:

   ```
   SSO_URL=https://web.if.ua
   SSO_INTERNAL_URL=http://127.0.0.1:3200
   SSO_CLIENT_ID=uno
   SSO_CLIENT_SECRET=<той самий секрет>
   ```
3. `bash deploy/update.sh`.

Старий акаунт гри з тим самим email (підтвердженим) приєднується до спільного при першому вході:
рейтинг і статистика лишаються. Twitch для запрошень у чат під'єднується в профілі гри, як і раніше.
