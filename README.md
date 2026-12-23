# Company USD rate predictor

Predicts the company's monthly USD→RUB rate from the Central Bank (CBR) daily rates.

[Русская версия ниже](#прогноз-курса-компании)

## Use it

Open the web version at https://raynir.github.io/salary-predictor/, or double-click `predictor.html` from the archive. The file opens in any browser and needs no installation, but the `src` folder must stay next to it. The web version has no company rates; load them in Settings. Settings are saved per browser and per address, so the web version and a local file don't share them. To move them, use "Export data" in Settings → Move your data, and "Import data" in the other copy. Importing replaces what that copy had saved. On a first visit with nothing saved, the page says what it does and offers to enter a salary or bring saved data over. An older archive has no export button; in Chrome and Edge a newer archive opened in the same browser sees the data the old one saved, so export from the newer one. There are four sections, in the sidebar or, on phones, in the bar at the bottom:

- Rate: the predicted company rate for the current month with a likely range, a field for the CBR rate you expect for the rest of the month (defaults to the latest rate), and the history chart and table comparing the model with past company rates. Finished months without a company rate yet show their CBR average and the model's estimate. You can enter a month's company rate here once it is known; it is saved in the browser, and "Download company rates CSV" gives the full list to put in `data/company_rates.csv`
- Calculator: the salary calculator described below, and what the same salary would have been in past months
- Payments: every payment of a year with dates and vacation pay, a calendar, and the salary periods and time off they are calculated from
- Settings: pay scheme, income tax, forecast model, exchange rate files, production calendar, moving data and Google Drive sync, installing as an app


The address bar remembers the open section (`predictor.html#salary`, `predictor.html#earnings/calendar`), so you can bookmark one.

On open, the page fetches any new CBR rates from cbr-xml-daily.ru, a public mirror of CBR data. Without internet it uses the rates in `src/data.js`.

## Calculator

The "Calculator" section estimates pay under the rate-linked scheme. A fixed share of the current salary X is paid as is. The rest is multiplied by Y, which depends on the company rate: Y = 0 at the lower bound, 1 at the base rate, and at most the maximum Y. The scheme's numbers are set in Settings → Pay scheme. The defaults are only an example (fixed share 0.5, lower bound 50 ₽, base 80 ₽, upper bound 100 ₽, maximum Y 2), so enter your own. The rate comes from the Rate section, or you can type your own.

There are two ways to get Y between the bounds:

- Two pieces: one straight line from the lower bound to the base, another from the base to the upper bound (100 ₽ → 2). Every bound gives exactly its Y.
- One line: a single line through the lower bound and the base (1/30 ≈ 0.033 per ruble with the defaults), capped at the maximum Y. The cap of 2 is reached at 110 ₽, so at 100 ₽ Y is 1.667.

The "Raise, %" field applies a raise to X before the split. For example, X = 100 000 with a 10% raise gives a base of 110 000, and with the default fixed share of 0.5, at Y ≈ 1.09 the salary is 115 000. The page shows the total change from the original X (+15%) and splits it into the raise (+10%) and the exchange rate (+5%). It also shows the break-even rate, the company rate at which the raised salary equals the current X. With the default settings and a 10% raise that is 74.55 ₽: below it, the rate takes back more than the raise gives. When the rate comes from the forecast, the page says whether the forecast range is above or below this level. Taxes don't move the break-even rate, so it is the same in the gross and net views.

The "This salary in past months" card shows what a salary of X would have paid in each month that has a company rate under the new system, using that month's actual company rate (the raise is not included). Green bars are months above X, red bars months below. The card also lists the total and average difference over the period.

All settings, the salary and the raise are saved in the browser.

## Payments

The "Payments" section shows every payment of a year: when the money comes and how much. The next payment and the year's total come first. The section has three views: overview, calendar, and "Salary and time off", where the salary periods, vacations and worked days off are entered.

- Salary is paid twice a month. On the 25th comes an advance for the working days from the 1st to the 15th: monthly salary × those days ÷ working days in the month. On the 10th of the next month comes the rest of the month. If the date is a weekend or holiday, the money comes on the last working day before it, even in the previous month or year (10 January 2027 is paid on 30 December 2026 and counts in 2026).
- Under the new system the advance covers only the fixed share. The rate-linked part comes with the rest on the 10th, at that month's company rate. Months without a company rate use the forecast: the rate predicted from the CBR rates published so far, and the current month's forecast for future months.
- Salary periods say what was paid when: from a date, a monthly salary, the old or the new system. A period lasts until the next one starts. A change in the middle of a month splits that month by working days. The new system uses the pay scheme from Settings; the "Raise" field of the calculator is not used here.
- Vacation days are not paid as salary. Vacation pay comes on the last working day before the vacation: average daily earnings × vacation days, where weekends count and public holidays don't. Average daily earnings follow the Labour Code: salary for the 12 full months before the vacation month ÷ days, a fully worked month counting as 29.3 days and a month with vacation as 29.3 × days not on vacation ÷ days in the month.
- A vacation can instead be marked as "Compensation": you keep working and get your salary as usual, and on top of it the same vacation pay for those days, calculated the same way and paid on the same date (the last working day before the first day). Compensated days are not taken out of the average earnings of later vacations, and a weekend inside them can still be marked as worked. A compensation can't overlap a real vacation.
- Work on a weekend or holiday pays twice the daily rate of its month (monthly salary ÷ working days × 2; under the new system with Y applied like the rest of the salary). It is paid like salary, by the day's date: days on the 1st–15th with the advance on the 25th (only the fixed share under the new system, the rate-linked part on the 10th), later days on the 10th of the next month. In the advance such a day on the 1st–15th also counts as a worked day, so one more day of salary comes on the 25th and the same amount less on the 10th; the month's total doesn't change. For example, in May 2025 (18 working days) with 1, 2, 8 and 9 May worked and a salary of 150 000 ₽, the advance on 23 May is 19/18 of the salary, 158 333 ₽ (137 750 ₽ after 13% tax), and the rest on 10 June is 7/18, 58 333 ₽ (50 750 ₽ after tax). It counts in the earnings used for vacation pay. Add these days under "Work on days off" or click a weekend or holiday in the calendar; a date that is a working day, on vacation or before the first salary period is shown in red and left out.
- With income tax on, tax is withheld from each payment year to date, by payment date, and the section gets the "Before tax / After tax" toggle.

The section also shows a calendar of the year with working days, weekends, public holidays, vacations, worked days off and paydays, and the year's day counts.

Under each month the calendar shows what was earned for that month, whenever it was paid: the month's salary (the advance on the 25th plus the rest on the 10th of the next month, worked days off included) and the vacation or compensation pay for the days that fall in it. Hover it to see the parts. Phones show one month at a time, with that month's payments listed under it. Vacation pay is split by day, so a vacation from 28 January to 10 February counts partly in January and partly in February, although it was paid in January. After tax, each part takes the tax of the payment it came with. The year's total for work done in it is listed above the payments; it differs from "Paid in" because December's rest comes in January and vacation pay may come in the month before.

### Filling in from an HR system

"Salary and time off" → "Fill in from your HR system" reads two things, so they don't have to be typed. Both show what was found before replacing anything, and both are read in the browser: nothing is sent anywhere.

- Time off, from a CSV or XLSX export with a header row and the columns "Event Type" (or "Type"), "From" and "Until" (Russian headers work too). Vacations and compensations become vacations; "Personal work day" becomes a worked day off. Rows marked as declined, cancelled or not approved are left out; pending ones are kept. Types the app doesn't count, such as unpaid leave or "Personal holiday", are left out and named in the preview. If dates like 08/10/2026 can be read both ways throughout the file, the app takes the order that gives shorter absences (month first if equal), and the preview says which one. Loading replaces the vacations and worked days off entered before.
- Salary periods, from the text of the compensation history table: select the table on the page, copy it and paste it. From a screenshot, copy the text out of the picture first with Snipping Tool on Windows 11 ("Text actions"), by selecting it in the photo on iPhone and Mac, or with Google Lens on Android. Each row needs an amount in rubles per month (or per year) and a start date, past rows also an end date, e.g. `₽1,440,000.00 / year  RUB 120,000/mo  Oct 1, 2025  Oct 31, 2026`. The periods have to follow one another without gaps. A row that also names a dollar amount per month or a fixed share ("Fix") is taken as the new system. The app doesn't recognize pictures itself: that would need a large library, and the app has none.

Vacations can also be entered one by one or loaded from a CSV with the first and last day on each line and optionally the type (`2026-08-10;2026-08-23` or `2026-08-10;2026-08-23;compensation`; without a type it is a vacation; a single date is a one-day vacation; a comma works as the separator too). Loading such a file replaces the list of vacations. "Download vacations template" gives a CSV with the current vacations, or only the header if there are none, to fill in and load back.

The Russian production calendar for 2024–2027 is built in (`data/holidays.csv`, embedded by `update_data.py`). "Download from xmlcalendar.ru" fetches the calendars for the years in the year list (the earliest data up to next year) from the xmlcalendar.ru data repository on GitHub; years not published yet are listed in the status line. The page can't read xmlcalendar.ru itself because that site doesn't allow requests from other pages. "Download template for <year>" gives the selected year's calendar as a CSV to edit and load back. A downloaded or loaded year replaces that year of the built-in calendar; "Reset to built-in calendar" undoes all of them. Accepted file formats:

- CSV with `date;type` lines (or `date,type`), type `holiday` (public holiday), `dayoff` (non-working weekday) or `workday` (working Saturday or Sunday). Other days follow Monday–Friday.
- The official production calendar CSV from data.gov.ru: a row per year, a column per month listing its days off (`*` shortened day, `+` moved day off).
- XML from xmlcalendar.ru (`https://xmlcalendar.ru/data/ru/<year>/calendar.xml`).

For a year without a calendar only weekends and the public holidays of art. 112 of the Labour Code are days off.

Salary periods, vacations, worked days off and loaded or downloaded calendars are saved in the browser.

## Income tax

Tax is on by default. Turn it off with "Account for income tax" in Settings. X is always entered before tax. With tax on, the Calculator and Payments sections get a "Before tax / After tax" toggle. All these toggles share one setting.

Tax rates are set as yearly ranges. Each rate applies only to the part of the year's income inside its range. The defaults are Russian NDFL 2025: 13% up to 2.4 million ₽, 15% to 5 million, 18% to 20 million, 20% to 50 million, 22% above. You can edit, add or remove ranges, or reset them.

Tax is withheld year to date, like NDFL. A month's tax is the tax on all income since January minus what was already withheld. With X = 300 000 the first eight months net 261 000 ₽ each. September is the first month after income passes 2.4 million, so it nets 255 000 ₽. For the history, earlier months of the same year use their actual salaries (months without a company rate count as X). After tax, each month is compared with what X alone would have netted in that month, so the dashed X line steps down when X crosses a range. In the calculator the raise counts from the selected month on.

## How it works

The company rate tracks the average CBR rate for the same calendar month, multiplied by a spread `k`. The app:

1. averages the CBR rates already published this month,
2. fills the remaining publication days (Tuesday to Saturday) with your expected rate,
3. multiplies the result by `k`, the median company ÷ CBR ratio over the last 12 months.

The backtest shows how far past predictions were off. Early in a month the error is larger, because most of the month's rates are still unknown.

The repository has no company rates (`data/company_rates.csv` holds only the header), so a fresh copy can't predict until it has some. Enter each month's company rate in the Rate section, or load a CSV in Settings → Exchange rates. Both are saved in your browser.

## Updating the data

Company rates are kept out of the repository. Put them in `private/company_rates.csv` (`private/` is in `.gitignore`) and add a line each month:

```
1,01.10.2026,84.10,Доллар США
```

Then run (Python 3.8+, no packages to install):

```
python update_data.py
```

The script downloads missing CBR rates from cbr.ru into `data/cbr_usd.csv`, regenerates `src/data.js` from the CSV files in `data/` (so without company rates), and prints the current prediction from `private/company_rates.csv` if it exists. To share, run `python make_zip.py` (`--with-sources` adds `data/`, `update_data.py` and this README for people who want to update the data themselves). The archive it builds embeds the rates from `private/company_rates.csv` in its `src/data.js` and takes the pay-scheme defaults from `private/scheme.json` (for example `{"fixed": "0.5", "lower": "50", "base": "80", "upper": "100", "yMin": "0", "yMax": "2"}`, with your own numbers). The repository itself keeps neither.

Options:

- `--no-fetch`: only regenerate `src/data.js` (offline)
- `--month 2026-10 --expected 85.5`: prediction for a given month and expected rate
- `--months 24`: number of past months used for `k` (0 means all)

Without Python, load the CSV files under Settings → Exchange rates. Loaded data is saved in that browser only.

CSV format: `nominal,date,curs,cdx`. Dates can be `M/D/YYYY` (as in `cbr_usd.csv`), `DD.MM.YYYY` or `YYYY-MM-DD`. The separator can be a comma or a semicolon.

## Sync between devices

In the web version, Settings → Sync with Google Drive → "Sign in with Google" keeps the same data on every device signed in to the same Google account. The data (the same as in an export file, without the CBR rates, which every device downloads itself) is stored as one file in the hidden app folder of the person's own Google Drive. It doesn't show among their files, and only this app, signed in as them, can read it; the app's author never gets it. Every change is saved there about three seconds later, and opening the app, or returning to it, loads a newer copy. If both the device and Drive changed since the last sync (or on the first sign-in, when both already have data), the page asks which copy to keep. Disconnecting keeps the data in the browser; "Delete data from Google Drive" removes the Drive copy.

Google's sign-in lasts about an hour. When it has expired, the header shows "Sync now": one click renews it (usually without asking anything) and syncs. Changes made meanwhile are kept and uploaded then.

Sync needs a web address, so it isn't available in the archive opened from a file. Export and import still work everywhere, for example to move data from the archive into the web version, which then syncs it.

## Install on a phone

The web version can be installed as an app: on Android in Chrome use the "Install" button in Settings or "Install app" in the browser menu; on iPhone and iPad tap Share in Safari, then "Add to Home Screen". It then opens from its own icon without the browser's address bar, and also works offline with the files and rates from the last visit (`sw.js`, a service worker, keeps them). Computers with Chrome or Edge can install it the same way.

## Web version

`.github/workflows/pages.yml` publishes the app to GitHub Pages whenever a GitHub release is published; commits between releases don't go live. It checks out the release tag, runs `update_data.py` to refresh the CBR rates (keeping the committed data if cbr.ru is unreachable), refuses to deploy if `data/company_rates.csv` has rows, and serves `predictor.html` (also as `index.html`) with `src/` and `sw.js`, built by `python make_zip.py --site _site`. To redeploy an older release, run the workflow by hand from the Actions tab and give it the tag. One-time setup: Settings → Pages → Source: GitHub Actions.

The web version is public. It never gets company rates. The pay-scheme defaults come from the repository secret `SCHEME_JSON` (the contents of `private/scheme.json`), which the workflow writes into the site's copy of `salary.js`, so they stay out of git but anyone opening the site can read them. Without the secret the site shows the example values. To set it: `gh secret set SCHEME_JSON < private/scheme.json`.

Google Drive sync needs an OAuth client ID, made once: in the Google Cloud console create a project, enable the Google Drive API, set up the OAuth consent screen (External; add the scope `.../auth/drive.appdata`, which Google treats as non-sensitive, then publish the app so it isn't limited to test users), and create an OAuth client of type "Web application" with the authorized JavaScript origin `https://raynir.github.io` (add `http://localhost:8000` to test locally). On the Branding page set the home page to `https://raynir.github.io/salary-predictor/`, the privacy policy to `https://raynir.github.io/salary-predictor/privacy.html` (`privacy.html` in the repository; keep it current when the app's data handling changes) and the authorized domain `raynir.github.io`. Put the client ID into `GOOGLE_CLIENT_ID` in `src/js/gdrive.js`. A client ID isn't a secret: it only works from the listed origins. With it empty, sync is hidden.

## Development

Markup is in `predictor.html`, styles in `src/styles.css`, code in `src/js/`, one file per area. There is no build step: edit and reload. See `AGENTS.md` for the file map and conventions.

---

# Прогноз курса компании

Прогнозирует месячный курс USD→RUB компании по дневным курсам ЦБ.

## Как пользоваться

Откройте веб-версию по адресу https://raynir.github.io/salary-predictor/ или `predictor.html` из архива двойным щелчком. Файл работает в любом браузере без установки, но папка `src` должна лежать рядом с ним. В веб-версии нет курсов компании; их можно загрузить в разделе «Настройки». Настройки сохраняются отдельно для каждого браузера и адреса, поэтому у веб-версии и локального файла они разные. Чтобы перенести их, нажмите «Экспортировать данные» в разделе «Настройки» → «Перенос данных», а в другой копии — «Импортировать данные». Импорт заменяет то, что было сохранено в той копии. При первом открытии, когда ничего не сохранено, страница рассказывает, что она умеет, и предлагает ввести зарплату или перенести сохранённые данные. В старых архивах кнопки экспорта нет; в Chrome и Edge новый архив, открытый в том же браузере, видит данные, сохранённые старым, так что экспортируйте из нового. Разделов четыре, они в боковой панели, а на телефоне в панели внизу экрана:

- Курс: прогноз курса компании на текущий месяц с вероятным диапазоном, поле для ожидаемого курса ЦБ до конца месяца (по умолчанию последний курс), график и таблица сравнения модели с прошлыми курсами компании. Завершённые месяцы, для которых курса компании ещё нет, показываются со средним курсом ЦБ и оценкой модели. Здесь же можно ввести курс компании за месяц, когда он станет известен; он сохраняется в браузере, а «Скачать CSV с курсами компании» даёт полный список для `data/company_rates.csv`
- Калькулятор: калькулятор зарплаты, описанный ниже, и какой была бы эта зарплата в прошлые месяцы
- Выплаты: все выплаты за год с датами и отпускными, календарь, а также периоды зарплаты и отпуска, по которым они считаются
- Настройки: схема оплаты, налог, модель прогноза, файлы с курсами, производственный календарь, перенос данных и синхронизация через Google Диск, установка как приложения


Открытый раздел запоминается в адресной строке (`predictor.html#salary`, `predictor.html#earnings/calendar`), его можно добавить в закладки.

При открытии страница подгружает новые курсы ЦБ с cbr-xml-daily.ru (публичное зеркало данных ЦБ). Без интернета используются курсы из `src/data.js`.

## Калькулятор

Раздел «Калькулятор» считает оплату по схеме с привязкой к курсу. Фиксированная доля текущей зарплаты X выплачивается как есть. Остаток умножается на Y, который зависит от курса компании: Y = 0 на нижней границе, 1 на базовом курсе и не больше максимального Y. Параметры схемы задаются в «Настройки» → «Схема оплаты». Значения по умолчанию только пример (фиксированная доля 0,5, нижняя граница 50 ₽, база 80 ₽, верхняя граница 100 ₽, максимальный Y 2), введите свои. Курс берётся из раздела «Курс», можно ввести свой.

Y между границами считается одним из двух способов:

- Два отрезка: одна прямая от нижней границы до базы, другая от базы до верхней границы (100 ₽ → 2). Каждая граница даёт ровно свой Y.
- Одна прямая: через нижнюю границу и базу (1/30 ≈ 0,033 за рубль при значениях по умолчанию), с ограничением максимальным Y. Ограничение 2 достигается при 110 ₽, поэтому при 100 ₽ Y равен 1,667.

Поле «Повышение, %» применяет повышение к X до разделения на части. Например, X = 100 000 с повышением на 10% даёт базу 110 000, и при фиксированной доле 0,5 по умолчанию и Y ≈ 1,09 зарплата составит 115 000. Страница показывает общее изменение относительно исходного X (+15%) и раскладывает его на повышение (+10%) и курс (+5%). Ещё она показывает курс безубыточности, то есть курс компании, при котором зарплата с повышением равна текущему X. При настройках по умолчанию и повышении на 10% это 74,55 ₽: ниже этого уровня курс забирает больше, чем даёт повышение. Если курс взят из прогноза, страница пишет, выше или ниже этого уровня диапазон прогноза. Налоги не сдвигают этот курс, поэтому он одинаковый в режимах до и после налога.

Карточка «Эта зарплата в прошлые месяцы» показывает, какой была бы зарплата X в каждом месяце, для которого есть курс компании, по новой системе, по фактическому курсу компании за этот месяц (без повышения). Зелёные столбцы означают месяцы выше X, красные ниже. Там же итоговая и средняя разница за весь период.

Все настройки, зарплата и повышение сохраняются в браузере.

## Выплаты

Раздел «Выплаты» показывает все выплаты за год: когда приходят деньги и сколько. Сначала идут следующая выплата и сумма за год. В разделе три вкладки: обзор, календарь и «Зарплата и отпуска», где вводятся периоды зарплаты, отпуска и отработанные выходные.

- Зарплата выплачивается два раза в месяц. 25-го приходит аванс за рабочие дни с 1-го по 15-е: месячная зарплата × эти дни ÷ рабочие дни месяца. 10-го числа следующего месяца приходит остаток за месяц. Если дата выпадает на выходной или праздник, деньги приходят в последний рабочий день перед ней, даже если это предыдущий месяц или год (10 января 2027 года выплачивается 30 декабря 2026 года и считается в 2026 году).
- По новой системе аванс считается только от фиксированной доли. Часть от курса приходит вместе с остатком 10-го, по курсу компании за этот месяц. Для месяцев без курса компании берётся прогноз: по уже опубликованным курсам ЦБ, а для будущих месяцев прогноз текущего месяца.
- Периоды зарплаты описывают, что и когда платили: с какой даты, месячная зарплата, старая или новая система. Период действует до начала следующего. Если смена приходится на середину месяца, месяц делится по рабочим дням. Новая система использует схему оплаты из настроек; поле «Повышение» из калькулятора здесь не используется.
- Дни отпуска не оплачиваются как зарплата. Отпускные приходят в последний рабочий день перед отпуском: средний дневной заработок × дни отпуска, где выходные считаются, а праздники нет. Средний дневной заработок считается по Трудовому кодексу: зарплата за 12 полных месяцев до месяца отпуска ÷ дни, где полностью отработанный месяц считается за 29,3 дня, а месяц с отпуском за 29,3 × дни вне отпуска ÷ дни месяца.
- Вместо отпуска можно указать тип «Компенсация»: вы продолжаете работать и получаете зарплату как обычно, а сверх неё такие же отпускные за эти дни, посчитанные так же и выплаченные в тот же день (последний рабочий день перед первым днём). Дни компенсации не исключаются из среднего заработка для следующих отпусков, а выходные внутри них можно отметить как отработанные. Компенсация не может пересекаться с отпуском.
- Работа в выходной или праздник оплачивается по двойной дневной ставке своего месяца (месячная зарплата ÷ рабочие дни × 2; по новой системе с множителем Y, как остальная зарплата). Выплачивается как зарплата, по дате дня: дни с 1-го по 15-е с авансом 25-го (по новой системе только фиксированная доля, часть от курса 10-го), более поздние дни 10-го числа следующего месяца. В авансе такой день с 1-го по 15-е ещё и считается отработанным, поэтому 25-го приходит на один день зарплаты больше, а 10-го на столько же меньше; итог за месяц не меняется. Например, в мае 2025 года (18 рабочих дней) при работе 1, 2, 8 и 9 мая и зарплате 150 000 ₽ аванс 23 мая составит 19/18 зарплаты, 158 333 ₽ (137 750 ₽ после налога 13%), а остаток 10 июня 7/18, 58 333 ₽ (50 750 ₽ после налога). Эти суммы учитываются в заработке для расчёта отпускных. Добавьте такие дни в блоке «Работа в выходные и праздники» или щёлкните по выходному в календаре; дата, которая приходится на рабочий день, на отпуск или раньше первого периода зарплаты, показывается красным и не учитывается.
- Если учёт налога включён, налог удерживается с каждой выплаты нарастающим итогом с начала года по дате выплаты, и в разделе появляется переключатель «До налога / После налога».

Ещё в разделе есть календарь года с рабочими днями, выходными, праздниками, отпусками, отработанными выходными и днями выплат, и количество дней за год.

Под каждым месяцем календарь показывает, сколько заработано за этот месяц, когда бы ни пришли деньги: зарплата за месяц (аванс 25-го плюс остаток 10-го числа следующего месяца, вместе с отработанными выходными) и отпускные или компенсация за дни, которые приходятся на этот месяц. При наведении видно, из чего состоит сумма. На телефоне календарь показывает по одному месяцу, а под ним список выплат этого месяца. Отпускные делятся по дням, поэтому отпуск с 28 января по 10 февраля считается частично в январе и частично в феврале, хотя выплачен в январе. После налога каждая часть считается с налогом той выплаты, с которой пришла. Итог за работу в году показан над списком выплат; он отличается от «Выплаты за год», потому что остаток за декабрь приходит в январе, а отпускные могут прийти в предыдущем месяце.

### Заполнение из кадровой системы

«Зарплата и отпуска» → «Заполнить из кадровой системы» читает две вещи, чтобы не вводить их вручную. Обе сначала показывают, что найдено, и только потом заменяют данные. Всё читается в браузере и никуда не отправляется.

- Отпуска из выгрузки CSV или XLSX со строкой заголовков и столбцами «Event Type» (или «Type»), «From» и «Until» (русские заголовки тоже подходят). Отпуска и компенсации попадают в список отпусков, «Personal work day» становится отработанным выходным. Строки с отметкой об отклонении, отмене или отсутствии согласования пропускаются, ожидающие согласования остаются. Типы, которые приложение не учитывает, например отпуск без сохранения зарплаты или «Personal holiday», пропускаются и перечисляются перед загрузкой. Если даты вида 08/10/2026 во всём файле можно прочитать двояко, выбирается порядок, при котором отсутствия короче (при равенстве месяц впереди), и перед загрузкой видно, какой. Загрузка заменяет введённые раньше отпуска и отработанные выходные.
- Периоды зарплаты из текста таблицы с историей зарплаты: выделите таблицу на странице, скопируйте и вставьте. Со скриншота сначала скопируйте текст: в Windows 11 «Ножницами» («Действия с текстом»), на iPhone и Mac выделением прямо на фото, на Android через Google Объектив. В каждой строке нужны сумма в рублях за месяц (или за год) и дата начала, в прошлых строках ещё и дата окончания, например `₽1,440,000.00 / year  RUB 120,000/mo  Oct 1, 2025  Oct 31, 2026`. Периоды должны идти друг за другом без перерывов. Строка, где указаны ещё и сумма в долларах за месяц или фиксированная доля («Fix»), считается новой системой. Сами картинки приложение не распознаёт: для этого нужна большая библиотека, а приложение обходится без них.

Отпуска можно также вводить по одному или загрузить из CSV с первым и последним днём в каждой строке и, если нужно, типом (`2026-08-10;2026-08-23` или `2026-08-10;2026-08-23;compensation`; без типа это отпуск; одна дата означает отпуск на один день; разделителем может быть и запятая). Загрузка такого файла заменяет список отпусков. «Скачать шаблон отпусков» даёт CSV с текущими отпусками или только с заголовком, если отпусков нет: заполните его и загрузите обратно.

Производственный календарь России на 2024–2027 годы встроен (`data/holidays.csv`, его встраивает `update_data.py`). «Загрузить с xmlcalendar.ru» скачивает календари на годы из списка лет (от самых ранних данных до следующего года) из репозитория данных xmlcalendar.ru на GitHub; ещё не опубликованные годы перечисляются в строке статуса. Сам сайт xmlcalendar.ru страница прочитать не может, потому что он не разрешает запросы с других страниц. «Скачать шаблон на <год>» даёт календарь выбранного года в CSV, чтобы его поправить и загрузить обратно. Скачанный или загруженный год заменяет этот год встроенного календаря; «Вернуть встроенный календарь» отменяет все такие замены. Форматы файлов:

- CSV со строками `дата;тип` (или `дата,тип`), тип `holiday` (праздник), `dayoff` (нерабочий будний день) или `workday` (рабочая суббота или воскресенье). Остальные дни считаются по схеме понедельник–пятница.
- Официальный CSV производственного календаря с data.gov.ru: строка на год, столбец на месяц со списком выходных (`*` сокращённый день, `+` перенесённый выходной).
- XML с xmlcalendar.ru (`https://xmlcalendar.ru/data/ru/<год>/calendar.xml`).

Для года без календаря выходными считаются только суббота, воскресенье и праздники из статьи 112 Трудового кодекса.

Периоды зарплаты, отпуска, отработанные выходные и загруженные или скачанные календари сохраняются в браузере.

## Налог на доходы

По умолчанию налог учитывается. Отключить его можно флажком «Учитывать налог на доходы» в разделе «Настройки». X всегда вводится до вычета налога. Когда налог учитывается, в разделах «Калькулятор» и «Выплаты» есть переключатель «До налога / После налога». Все эти переключатели управляют одной настройкой.

Ставки задаются диапазонами годового дохода. Каждая ставка действует только на часть дохода за год внутри своего диапазона. По умолчанию это НДФЛ 2025: 13% до 2,4 млн ₽, 15% до 5 млн, 18% до 20 млн, 20% до 50 млн, 22% свыше. Диапазоны можно менять, добавлять, удалять или вернуть к исходным.

Налог удерживается нарастающим итогом с начала года, как НДФЛ. Налог за месяц равен налогу со всего дохода с января минус уже удержанное. При X = 300 000 первые восемь месяцев дают по 261 000 ₽ на руки. Сентябрь первый месяц после того, как доход превысил 2,4 млн, поэтому он даёт 255 000 ₽. В истории прошлые месяцы того же года берутся с их фактической зарплатой (месяцы без курса компании считаются как X). После налога каждый месяц сравнивается с тем, что осталось бы от X в том же месяце, поэтому пунктирная линия X опускается ступенькой, когда X переходит в следующий диапазон. В калькуляторе повышение учитывается начиная с выбранного месяца.

## Как считается

Курс компании следует за средним курсом ЦБ за тот же календарный месяц, умноженным на коэффициент `k`. Приложение:

1. усредняет уже опубликованные в этом месяце курсы ЦБ,
2. заполняет оставшиеся дни публикации (вторник–суббота) ожидаемым курсом,
3. умножает результат на `k`, медиану отношения курса компании к среднему ЦБ за последние 12 месяцев.

Проверка на истории показывает, насколько ошибались прошлые прогнозы. В начале месяца ошибка больше, потому что большая часть курсов ещё неизвестна.

В репозитории нет курсов компании (в `data/company_rates.csv` только заголовок), поэтому новая копия не может прогнозировать, пока их нет. Вводите курс компании за каждый месяц в разделе «Курс» или загрузите CSV: «Настройки» → «Курсы валют». И то и другое сохраняется в браузере.

## Обновление данных

Курсы компании не хранятся в репозитории. Положите их в `private/company_rates.csv` (`private/` указана в `.gitignore`) и каждый месяц добавляйте строку:

```
1,01.10.2026,84.10,Доллар США
```

Затем запустите (Python 3.8+, ничего устанавливать не нужно):

```
python update_data.py
```

Скрипт докачает недостающие курсы с cbr.ru в `data/cbr_usd.csv`, пересоберёт `src/data.js` из CSV-файлов в `data/` (то есть без курсов компании) и выведет текущий прогноз по `private/company_rates.csv`, если он есть. Для раздачи запустите `python make_zip.py` (`--with-sources` добавляет `data/`, `update_data.py` и этот README для тех, кто хочет обновлять данные сам). В собранном архиве `src/data.js` содержит курсы из `private/company_rates.csv`, а параметры схемы по умолчанию берутся из `private/scheme.json` (например `{"fixed": "0.5", "lower": "50", "base": "80", "upper": "100", "yMin": "0", "yMax": "2"}`, with your own numbers). В самом репозитории нет ни того, ни другого.

Параметры:

- `--no-fetch`: только пересобрать `src/data.js` без интернета
- `--month 2026-10 --expected 85.5`: прогноз для месяца и ожидаемого курса
- `--months 24`: сколько прошлых месяцев использовать для `k` (0 означает все)

Без Python загрузите CSV в «Настройки» → «Курсы валют». Загруженные данные сохраняются только в этом браузере.

Формат CSV: `nominal,date,curs,cdx`. Даты в формате `M/D/YYYY` (как в `cbr_usd.csv`), `DD.MM.YYYY` или `YYYY-MM-DD`. Разделитель: запятая или точка с запятой.

## Синхронизация между устройствами

В веб-версии «Настройки» → «Синхронизация через Google Диск» → «Войти через Google» делает данные одинаковыми на всех устройствах, где выполнен вход в тот же аккаунт Google. Данные (те же, что в файле экспорта, без курсов ЦБ, которые каждое устройство скачивает само) хранятся одним файлом в скрытой папке приложения на собственном Google Диске человека. Среди его файлов он не виден, прочитать его может только это приложение от его имени; автор приложения его не получает. Каждое изменение сохраняется туда примерно через три секунды, а при открытии приложения или возврате в него загружается более новая копия. Если с последней синхронизации изменились и устройство, и Диск (или при первом входе, когда данные есть и там и там), страница спрашивает, какую копию оставить. При отключении данные в браузере остаются; «Удалить данные с Google Диска» удаляет копию на Диске.

Вход через Google действует около часа. Когда он истёк, в заголовке появляется «Синхронизировать»: один щелчок обновляет вход (обычно ничего не спрашивая) и синхронизирует. Изменения, сделанные за это время, сохраняются и тогда же загружаются.

Синхронизации нужен веб-адрес, поэтому в архиве, открытом из файла, её нет. Экспорт и импорт работают везде, например чтобы перенести данные из архива в веб-версию, которая затем их синхронизирует.

## Установка на телефон

Веб-версию можно установить как приложение: на Android в Chrome — кнопкой «Установить» в разделе «Настройки» или «Установить приложение» в меню браузера; на iPhone и iPad — в Safari «Поделиться» → «На экран „Домой“». После этого оно открывается со своего значка без адресной строки и работает без интернета с файлами и курсами последнего посещения (их хранит service worker `sw.js`). На компьютере в Chrome или Edge его можно установить так же.

## Веб-версия

`.github/workflows/pages.yml` публикует приложение на GitHub Pages при каждом опубликованном релизе на GitHub; коммиты между релизами на сайт не попадают. Workflow берёт код по тегу релиза, запускает `update_data.py`, чтобы обновить курсы ЦБ (если cbr.ru недоступен, остаются данные из репозитория), отказывается публиковать, если в `data/company_rates.csv` есть строки, и выкладывает `predictor.html` (также как `index.html`) вместе с `src/` и `sw.js`, собранные командой `python make_zip.py --site _site`. Чтобы заново выложить старый релиз, запустите workflow вручную на вкладке Actions и укажите тег. Однократная настройка: Settings → Pages → Source: GitHub Actions.

Веб-версия публичная. Курсы компании в неё никогда не попадают. Параметры схемы оплаты по умолчанию берутся из секрета репозитория `SCHEME_JSON` (содержимое `private/scheme.json`): workflow подставляет их в копию `salary.js` на сайте, поэтому в git их нет, но любой посетитель сайта может их прочитать. Без секрета на сайте остаются примерные значения. Задать секрет: `gh secret set SCHEME_JSON < private/scheme.json`.

Для синхронизации через Google Диск нужен OAuth client ID, создаётся один раз: в Google Cloud console создайте проект, включите Google Drive API, настройте OAuth consent screen (External; добавьте scope `.../auth/drive.appdata`, который Google считает не чувствительным, затем опубликуйте приложение, чтобы оно не было ограничено тестовыми пользователями) и создайте OAuth client типа «Web application» с authorized JavaScript origin `https://raynir.github.io` (для проверки на своём компьютере добавьте `http://localhost:8000`). На странице Branding укажите домашнюю страницу `https://raynir.github.io/salary-predictor/`, политику конфиденциальности `https://raynir.github.io/salary-predictor/privacy.html` (`privacy.html` в репозитории; обновляйте его, если меняется обращение приложения с данными) и authorized domain `raynir.github.io`. Запишите client ID в `GOOGLE_CLIENT_ID` в `src/js/gdrive.js`. Client ID не секрет: он работает только с указанных адресов. Пока он пустой, синхронизация скрыта.

## Разработка

Разметка в `predictor.html`, стили в `src/styles.css`, код в `src/js/`, по файлу на каждую часть. Сборки нет: правите и перезагружаете страницу. Карта файлов и правила описаны в `AGENTS.md`.
