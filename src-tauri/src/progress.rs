//! Инвентарь: считает, сколько ты слушаешь, и выдаёт предметы из data/items.json.
use crate::settings::MODELS;
use chrono::{DateTime, Datelike, Days, Local, Timelike};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::LazyLock;

const COUNT_AFTER: f64 = 30.0; // трек засчитан, если звучал хотя бы 30 секунд
const MAX_STEP: f64 = 10.0; // после сна компьютера не приписываем часы

// Красят одно и то же место: надел один, другой снимается
const RIVALS: [[&str; 2]; 4] = [["gold", "galaxy"], ["chrome", "neon"], ["santa", "ears"], ["tree", "nightcap"]];

#[derive(Clone, Deserialize, Serialize)]
pub struct Item {
    pub id: String,
    stat: String,
    need: f64,
    #[serde(default)]
    secret: bool,
    /// Новогодний: выдаётся и виден только в праздники
    #[serde(default)]
    festive: bool,
    icon: Vec<String>,
}
pub static ITEMS: LazyLock<Vec<Item>> = LazyLock::new(|| serde_json::from_str(include_str!("../../data/items.json")).expect("data/items.json"));

#[derive(Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Data {
    pub tracks: u32,
    pub seconds: f64,
    pub night_seconds: f64,
    pub wallpapers: Vec<String>,
    pub streak: u32,
    pub best_streak: u32,
    pub signals: u32,
    pub repairs: u32,        // починили кулаком
    pub turns: u32,          // полные обороты рукой
    pub photos: u32,
    pub naps: u32,           // заснули под таймер
    pub hides: u32,          // прятались от игр
    pub stares: u32,         // долго смотрели радио в спину
    pub shuffled: u32,       // треки, сыгранные вразброс
    pub loops: u32,          // сколько раз подряд крутили один трек
    pub djs: u32,            // сколько раз говорил диджей
    pub notes: u32,          // поймали мышкой ноту
    pub pets: u32,           // погладили
    pub stations: u32,       // нашли станцию второй ручкой
    pub shakes: u32,         // потрясли
    pub drums: u32,          // стукнули по динамику
    pub twangs: u32,         // щёлкнули по антенне
    pub mercies: u32,        // погладили разбитое
    pub models: Vec<String>, // какие корпуса видели
    pub wrecks: Vec<String>, // какие корпуса разбили
    pub xmas: Xmas,
    pub last_day: Option<String>,
    pub unlocked: Vec<String>,
    pub worn: Vec<String>,
}

/// Что сделали за одни праздники. Каждую зиму счёт начинается с нуля
#[derive(Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Xmas {
    pub winter: i32, // год, в котором эта зима началась
    pub tracks: u32,
    pub seconds: f64,
    pub days: Vec<String>, // дни, когда звучала музыка
    pub flakes: u32,
    pub shakes: u32,
    pub carols: u32,       // нашли праздничную станцию
    pub midnights: u32,    // играли в новогоднюю ночь
}

/// Праздники с 20 декабря по 14 января: год, в котором началась зима. В остальные дни None
pub fn winter_of(now: &DateTime<Local>) -> Option<i32> {
    match (now.month(), now.day()) {
        (12, 20..) => Some(now.year()),
        (1, ..=14) => Some(now.year() - 1),
        _ => None,
    }
}

/// Новогодняя ночь: час до полуночи и час после
fn is_new_year(now: &DateTime<Local>) -> bool {
    matches!((now.month(), now.day(), now.hour()), (12, 31, 23) | (1, 1, 0))
}

fn is_festive(id: &str) -> bool {
    ITEMS.iter().any(|i| i.festive && i.id == id)
}

fn are_rivals(a: &str, b: &str) -> bool {
    a != b && RIVALS.iter().any(|pair| pair.contains(&a) && pair.contains(&b))
}

/// night: с какого часа, до какого; умеет и через полночь, например [22, 6]
pub fn is_night(night: Option<[u32; 2]>, hour: u32) -> bool {
    match night {
        None => false,
        Some([from, to]) if from <= to => hour >= from && hour < to,
        Some([from, to]) => hour >= from || hour < to,
    }
}

// Без нулей впереди: так дни записывала прежняя версия, и серия не должна оборваться
fn day_of(date: &DateTime<Local>) -> String {
    format!("{}-{}-{}", date.year(), date.month(), date.day())
}

#[derive(Default)]
pub struct Progress {
    pub data: Data,
    track: String,
    heard: f64,
    shuffle: bool,
    looping: Option<f64>, // длина трека, если он стоит на повторе
    laps: f64,            // сколько кругов он так прошёл
    dj_talks: bool,
    festive: bool, // сейчас праздники
}

impl Progress {
    pub fn new(data: Data) -> Self {
        Progress { data, ..Default::default() }
    }

    /// Сверяется с календарём. true: праздники начались или кончились, окну пора это узнать
    pub fn look_at_calendar(&mut self, now: &DateTime<Local>) -> bool {
        let winter = winter_of(now);
        if let Some(winter) = winter {
            if self.data.xmas.winter != winter {
                self.data.xmas = Xmas { winter, ..Default::default() };
            }
        }
        std::mem::replace(&mut self.festive, winter.is_some()) != winter.is_some()
    }

    // После праздников новогодние вещи прячем, но не отнимаем: через год вернутся
    fn hidden(&self, id: &str) -> bool {
        !self.festive && is_festive(id)
    }

    fn value(&self, stat: &str) -> f64 {
        let d = &self.data;
        match stat {
            "tracks" => d.tracks.into(),
            "seconds" => d.seconds,
            "nightSeconds" => d.night_seconds,
            "wallpapers" => d.wallpapers.len() as f64,
            "bestStreak" => d.best_streak.into(),
            "signals" => d.signals.into(),
            "repairs" => d.repairs.into(),
            "turns" => d.turns.into(),
            "photos" => d.photos.into(),
            "naps" => d.naps.into(),
            "hides" => d.hides.into(),
            "stares" => d.stares.into(),
            "shuffled" => d.shuffled.into(),
            "loops" => d.loops.into(),
            "djs" => d.djs.into(),
            "notes" => d.notes.into(),
            "pets" => d.pets.into(),
            "stations" => d.stations.into(),
            "shakes" => d.shakes.into(),
            "drums" => d.drums.into(),
            "twangs" => d.twangs.into(),
            "mercies" => d.mercies.into(),
            "models" => d.models.len() as f64,
            "wrecks" => d.wrecks.len() as f64,
            "xmasTracks" => d.xmas.tracks.into(),
            "xmasSeconds" => d.xmas.seconds,
            "xmasDays" => d.xmas.days.len() as f64,
            "flakes" => d.xmas.flakes.into(),
            "xmasShakes" => d.xmas.shakes.into(),
            "carols" => d.xmas.carols.into(),
            "midnights" => d.xmas.midnights.into(),
            _ => 0.0,
        }
    }

    /// Новые предметы сразу надеваются
    fn check(&mut self) -> Vec<String> {
        let fresh: Vec<String> = ITEMS.iter().filter(|i| !self.hidden(&i.id) && !self.data.unlocked.contains(&i.id) && self.value(&i.stat) >= i.need).map(|i| i.id.clone()).collect();
        self.data.unlocked.extend(fresh.clone());
        for id in &fresh {
            self.put_on(id);
        }
        fresh
    }

    fn put_on(&mut self, id: &str) {
        // Новогодняя вещь обычную не снимает, а только заслоняет: после праздников та снова на месте.
        // Спрятанную до следующей зимы тоже не трогаем
        let festive = is_festive(id);
        let worn = std::mem::take(&mut self.data.worn);
        self.data.worn = worn.into_iter().filter(|other| other != id && (!are_rivals(id, other) || (festive && !is_festive(other)) || self.hidden(other))).collect();
        self.data.worn.push(id.to_string());
    }

    /// Что сейчас видно на радио
    fn shown(&self) -> Vec<String> {
        let worn = &self.data.worn;
        let covered = |id: &str| !is_festive(id) && worn.iter().any(|other| is_festive(other) && !self.hidden(other) && are_rivals(id, other));
        worn.iter().filter(|id| !self.hidden(id) && !covered(id)).cloned().collect()
    }

    /// Режимы плеера, вызывать перед listen. looping: длина трека, если он стоит на повторе
    pub fn tune(&mut self, shuffle: bool, looping: Option<f64>) {
        self.shuffle = shuffle;
        self.looping = looping;
    }

    /// talks: говорит ли диджей, None если Spotify молчит. Пауза посреди реплики новым выходом не считается
    pub fn hear_dj(&mut self, talks: Option<bool>) -> Vec<String> {
        let Some(talks) = talks else { return Vec::new() };
        let started = talks && !self.dj_talks;
        self.dj_talks = talks;
        if started { self.act("djs") } else { Vec::new() }
    }

    /// Вызывается, пока играет музыка. Возвращает id новых предметов
    pub fn listen(&mut self, track: &str, elapsed: f64, night: Option<[u32; 2]>, now: DateTime<Local>) -> Vec<String> {
        self.look_at_calendar(&now);
        let step = elapsed.clamp(0.0, MAX_STEP);
        self.data.seconds += step;
        if is_night(night, now.hour()) {
            self.data.night_seconds += step;
        }
        if track != self.track {
            self.track = track.to_string();
            self.heard = 0.0;
            self.laps = 0.0;
        }
        match self.looping {
            // Складываем доли круга, а не секунды: при смене трека длина приходит раньше названия.
            // Длина ещё не пришла: шаг пропускаем, счёт не сбрасываем
            Some(length) if length > 0.0 => {
                self.laps += step / length;
                self.data.loops = self.data.loops.max((self.laps + 1e-6) as u32);
            }
            Some(_) => {}
            None => self.laps = 0.0,
        }
        let before = self.heard;
        self.heard += step;
        if before < COUNT_AFTER && self.heard >= COUNT_AFTER {
            self.data.tracks += 1;
            self.data.shuffled += u32::from(self.shuffle);
            self.data.xmas.tracks += u32::from(self.festive);
        }

        let today = day_of(&now);
        if self.festive {
            let xmas = &mut self.data.xmas;
            xmas.seconds += step;
            if !xmas.days.contains(&today) {
                xmas.days.push(today.clone());
            }
            if is_new_year(&now) {
                xmas.midnights = 1;
            }
        }
        if self.data.last_day.as_deref() != Some(&today) {
            let yesterday = now.date_naive().checked_sub_days(Days::new(1)).map(|d| format!("{}-{}-{}", d.year(), d.month(), d.day()));
            self.data.streak = if self.data.last_day == yesterday { self.data.streak + 1 } else { 1 };
            self.data.best_streak = self.data.best_streak.max(self.data.streak);
            self.data.last_day = Some(today);
        }
        self.check()
    }

    pub fn see_wallpaper(&mut self, key: &str) -> Vec<String> {
        if !self.data.wallpapers.iter().any(|w| w == key) {
            self.data.wallpapers.push(key.to_string());
        }
        self.check()
    }

    /// Что сделали с радио: "repairs", "photos", "model:tv" или "wreck:tv". Незнакомое пропускаем
    pub fn act(&mut self, what: &str) -> Vec<String> {
        if what == "shakes" && self.festive {
            self.data.xmas.shakes = self.data.xmas.shakes.saturating_add(1);
        }
        let d = &mut self.data;
        let count = match what {
            "flakes" | "carols" if !self.festive => return Vec::new(),
            "flakes" => &mut d.xmas.flakes,
            "carols" => &mut d.xmas.carols,
            "repairs" => &mut d.repairs,
            "turns" => &mut d.turns,
            "photos" => &mut d.photos,
            "naps" => &mut d.naps,
            "hides" => &mut d.hides,
            "stares" => &mut d.stares,
            "djs" => &mut d.djs,
            "notes" => &mut d.notes,
            "pets" => &mut d.pets,
            "stations" => &mut d.stations,
            "shakes" => &mut d.shakes,
            "drums" => &mut d.drums,
            "twangs" => &mut d.twangs,
            "mercies" => &mut d.mercies,
            _ => {
                let (list, model) = match what.split_once(':') {
                    Some(("model", model)) => (&mut d.models, model),
                    Some(("wreck", model)) => (&mut d.wrecks, model),
                    _ => return Vec::new(),
                };
                // Нулевая модель это «под обои», отдельного корпуса у неё нет
                if MODELS[1..].contains(&model) && !list.iter().any(|own| own == model) {
                    list.push(model.to_string());
                }
                return self.check();
            }
        };
        *count = count.saturating_add(1);
        self.check()
    }

    pub fn catch_signal(&mut self) -> Vec<String> {
        self.data.signals += 1;
        self.check()
    }

    /// Надевает или снимает. Закрытый предмет надеть нельзя
    pub fn toggle(&mut self, id: &str) {
        if self.hidden(id) || !self.data.unlocked.iter().any(|x| x == id) {
            return;
        }
        if self.shown().iter().any(|x| x == id) {
            self.data.worn.retain(|x| x != id);
        } else {
            self.put_on(id);
        }
    }

    pub fn view(&self, fresh: &[String]) -> Value {
        let values: serde_json::Map<String, Value> = ITEMS.iter().map(|i| (i.id.clone(), self.value(&i.stat).into())).collect();
        let unlocked: Vec<&String> = self.data.unlocked.iter().filter(|id| !self.hidden(id)).collect();
        json!({ "unlocked": unlocked, "worn": self.shown(), "values": values, "fresh": fresh, "festive": self.festive })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    const NIGHT: Option<[u32; 2]> = Some([0, 6]);
    fn day(month: u32, d: u32) -> DateTime<Local> {
        Local.with_ymd_and_hms(2026, month, d, 12, 0, 0).unwrap()
    }
    fn listen(p: &mut Progress, track: &str, seconds: u32) -> Vec<String> {
        (0..seconds / 5).flat_map(|_| p.listen(track, 5.0, NIGHT, day(12, 1))).collect()
    }

    #[test]
    fn track_counts_once_after_30_seconds() {
        let mut p = Progress::default();
        listen(&mut p, "a", 25);
        assert_eq!(p.data.tracks, 0);
        listen(&mut p, "a", 600);
        assert_eq!(p.data.tracks, 1);
    }

    #[test]
    fn tenth_track_gives_bolt() {
        let mut p = Progress::default();
        let fresh: Vec<String> = (0..12).flat_map(|i| listen(&mut p, &format!("t{i}"), 40)).collect();
        assert_eq!(fresh, ["bolt"]);
        assert_eq!(p.data.worn, ["bolt"]);
        p.toggle("bolt");
        assert!(p.data.worn.is_empty());
        p.toggle("gold");
        assert!(p.data.worn.is_empty(), "закрытый предмет надеть нельзя");
    }

    #[test]
    fn computer_sleep_adds_no_hours() {
        let mut p = Progress::default();
        p.listen("a", 8.0 * 3600.0, NIGHT, day(12, 1));
        assert!(p.data.seconds <= 10.0);
    }

    #[test]
    fn streak_grows_breaks_and_remembers() {
        let mut p = Progress::default();
        for d in [1, 2, 3, 3, 5] {
            p.listen("a", 5.0, NIGHT, day(12, d));
        }
        assert_eq!((p.data.streak, p.data.best_streak), (1, 3));
        let mut p = Progress::default();
        p.listen("a", 5.0, NIGHT, day(11, 30));
        p.listen("a", 5.0, NIGHT, day(12, 1));
        assert_eq!(p.data.streak, 2, "смена месяца");
    }

    #[test]
    fn night_hours() {
        assert!(is_night(NIGHT, 3) && !is_night(NIGHT, 6));
        assert!(is_night(Some([22, 6]), 23) && !is_night(Some([22, 6]), 12));
        assert!(!is_night(None, 3));
    }

    #[test]
    fn reads_file_of_the_old_version() {
        // Дни и поля прежней версии: серия продолжается, предметы на месте
        let old = r#"{"tracks":37,"seconds":5112.69800000001,"nightSeconds":5112.6,"wallpapers":["x"],"streak":1,"bestStreak":1,"signals":0,"lastDay":"2026-12-1","unlocked":["bolt","knobs"],"worn":["bolt"]}"#;
        let mut p = Progress::new(serde_json::from_str(old).unwrap());
        p.listen("a", 5.0, NIGHT, day(12, 2));
        assert_eq!((p.data.tracks, p.data.streak), (37, 2));
        let again: Value = serde_json::to_value(&p.data).unwrap();
        assert_eq!(again["lastDay"], "2026-12-2");
        assert_eq!(again["nightSeconds"], 5112.6);
    }

    #[test]
    fn actions_give_items() {
        let mut p = Progress::default();
        assert!((0..4).all(|_| p.act("photos").is_empty()));
        assert_eq!(p.act("photos"), ["polaroid"]);
        assert!(p.act("photos").is_empty(), "второй раз не дают");
        assert_eq!(p.act("repairs"), ["patch"]);
        assert_eq!(p.act("stares"), ["googly"]);
        // Один и тот же корпус считается раз, выдуманный не считается
        for model in ["tv", "tv", "auto", "robot", ""] {
            assert!(p.act(&format!("model:{model}")).is_empty());
        }
        assert_eq!(p.data.models, ["tv"]);
        let fresh: Vec<String> = MODELS[1..].iter().flat_map(|m| p.act(&format!("model:{m}"))).collect();
        assert_eq!(fresh, ["rainbow"]);
        let fresh: Vec<String> = MODELS.iter().flat_map(|m| p.act(&format!("wreck:{m}"))).collect();
        assert_eq!((fresh, p.data.wrecks.len()), (vec!["hammer".to_string()], 5));
        p.act("seconds");
        assert_eq!(p.data.seconds, 0.0);
    }

    #[test]
    fn games_with_the_radio_give_items() {
        for (what, times, item) in [("notes", 30, "duck"), ("pets", 15, "ears"), ("stations", 5, "ufo"), ("shakes", 5, "stars"), ("drums", 100, "neon"), ("twangs", 25, "flag"), ("mercies", 1, "hearts")] {
            let mut p = Progress::default();
            assert!((1..times).all(|_| p.act(what).is_empty()), "{what}: рано");
            assert_eq!(p.act(what), [item]);
        }
    }

    #[test]
    fn rivals_replace_each_other() {
        let mut p = Progress::default();
        p.data.unlocked = vec!["gold".into(), "galaxy".into(), "bolt".into()];
        for id in ["bolt", "gold", "galaxy"] {
            p.toggle(id);
        }
        assert_eq!(p.data.worn, ["bolt", "galaxy"]);
        p.toggle("gold");
        assert_eq!(p.data.worn, ["bolt", "gold"]);
        p.toggle("gold");
        assert_eq!(p.data.worn, ["bolt"], "снял: соперник сам не возвращается");
    }

    #[test]
    fn winter_holidays() {
        let at = |year, month, d, hour| Local.with_ymd_and_hms(year, month, d, hour, 0, 0).unwrap();
        for (now, winter) in [(at(2026, 12, 19, 23), None), (at(2026, 12, 20, 0), Some(2026)), (at(2027, 1, 14, 23), Some(2026)), (at(2027, 1, 15, 0), None), (at(2027, 7, 1, 12), None)] {
            assert_eq!(winter_of(&now), winter, "{now}");
        }

        // До праздников старые заслуги и снежинки не считаются
        let mut p = Progress::default();
        p.look_at_calendar(&at(2026, 12, 19, 12));
        (0..20).for_each(|_| { p.act("flakes"); p.act("shakes"); p.act("carols"); });
        assert_eq!((p.data.xmas.flakes, p.data.xmas.shakes, p.data.xmas.carols), (0, 0, 0));
        assert!(p.look_at_calendar(&at(2026, 12, 20, 0)), "праздник начался");
        assert!(!p.look_at_calendar(&at(2026, 12, 20, 1)));
        for (what, times, item) in [("flakes", 12, "mandarin"), ("shakes", 10, "globe"), ("carols", 1, "tree")] {
            assert!((1..times).all(|_| p.act(what).is_empty()), "{what}: рано");
            assert_eq!(p.act(what), [item]);
        }
        // Пять дней, двадцать треков, три часа
        let mut fresh = Vec::new();
        for d in 21..=25 {
            for track in 0..4 {
                for _ in 0..54 {
                    fresh.extend(p.listen(&format!("{d}-{track}"), 10.0, NIGHT, at(2026, 12, d, 12)));
                }
            }
        }
        assert!(["garland", "santa", "snowman"].iter().all(|id| fresh.contains(&id.to_string())), "{fresh:?}");
        assert!(!p.data.worn.contains(&"nightcap".to_string()));

        // После праздников вещи спрятаны, но не потеряны
        assert!(p.look_at_calendar(&at(2027, 1, 15, 0)), "праздник кончился");
        let view = p.view(&[]);
        assert_eq!(view["festive"], false);
        for list in ["worn", "unlocked"] {
            assert!(!view[list].as_array().unwrap().iter().any(|id| ["santa", "tree", "globe"].contains(&id.as_str().unwrap())), "{list}");
        }
        let worn = p.data.worn.clone();
        p.toggle("santa");
        assert_eq!(p.data.worn, worn);
        // Через год вещи на месте, а счёт новый
        assert!(p.look_at_calendar(&at(2027, 12, 20, 9)));
        assert!(p.view(&[])["worn"].as_array().unwrap().iter().any(|id| id == "santa"));
        assert_eq!((p.data.xmas.winter, p.data.xmas.tracks, p.data.xmas.flakes), (2027, 0, 0));
    }

    #[test]
    fn festive_things_give_the_place_back() {
        let at = |year, month, d| Local.with_ymd_and_hms(year, month, d, 12, 0, 0).unwrap();
        let mut p = Progress::default();
        p.data.unlocked = vec!["ears".into(), "santa".into(), "bolt".into()];
        p.look_at_calendar(&at(2026, 12, 25));
        p.toggle("ears");
        p.toggle("santa");
        assert_eq!(p.shown(), ["santa"]);
        // После праздников ушки снова на месте, их можно снять и надеть, колпак ждёт зимы
        p.look_at_calendar(&at(2027, 1, 15));
        assert_eq!(p.shown(), ["ears"]);
        p.toggle("ears");
        assert!(p.shown().is_empty());
        p.toggle("ears");
        assert_eq!(p.shown(), ["ears"]);
        p.look_at_calendar(&at(2027, 12, 20));
        assert_eq!(p.shown(), ["santa"]);
        // В праздники ушки можно вернуть и самому, тогда колпак снимется
        p.toggle("ears");
        assert_eq!(p.shown(), ["ears"]);
        p.toggle("santa");
        p.toggle("santa");
        assert_eq!(p.shown(), ["ears"]);
    }

    #[test]
    fn new_year_night_gives_sparkler() {
        let at = |year, month, d, hour| Local.with_ymd_and_hms(year, month, d, hour, 30, 0).unwrap();
        for (now, given) in [(at(2026, 12, 31, 22), false), (at(2026, 12, 31, 23), true), (at(2027, 1, 1, 0), true), (at(2027, 1, 1, 1), false), (at(2026, 12, 30, 23), false)] {
            assert_eq!(Progress::default().listen("a", 5.0, NIGHT, now).contains(&"sparkler".to_string()), given, "{now}");
        }
    }

    #[test]
    fn modes_give_items() {
        let mut p = Progress::default();
        listen(&mut p, "a", 40);
        assert_eq!(p.data.shuffled, 0, "по порядку не считается");
        p.tune(true, None);
        let fresh: Vec<String> = (0..20).flat_map(|i| listen(&mut p, &format!("t{i}"), 40)).collect();
        assert!(fresh.contains(&"dice".to_string()));

        // Пять полных кругов по 100 секунд. Выключил повтор или сменил трек: счёт сначала
        let mut p = Progress::default();
        p.tune(false, Some(100.0));
        assert!(!listen(&mut p, "a", 450).contains(&"record".to_string()));
        p.tune(false, None);
        listen(&mut p, "a", 5);
        p.tune(false, Some(100.0));
        listen(&mut p, "a", 450);
        assert_eq!(p.data.loops, 4);
        listen(&mut p, "b", 60);
        assert_eq!(p.data.loops, 4);
        assert!(listen(&mut p, "b", 440).contains(&"record".to_string()));
        p.tune(false, Some(0.0));
        listen(&mut p, "c", 60);
        assert_eq!(p.data.loops, 5, "длина неизвестна: не считаем");

        // Длина мигнула: счёт не сорвался и чужой длиной не раздулся
        let mut p = Progress::default();
        p.tune(false, Some(600.0));
        listen(&mut p, "long", 595);
        p.tune(false, Some(0.0));
        p.listen("long", 5.0, NIGHT, day(12, 1));
        p.tune(false, Some(100.0));
        p.listen("long", 5.0, NIGHT, day(12, 1));
        assert_eq!(p.data.loops, 1);

        // Пауза и плей на одной реплике это один выход
        for _ in 0..20 {
            assert!(p.hear_dj(Some(true)).is_empty());
            assert!(p.hear_dj(None).is_empty());
        }
        assert_eq!(p.data.djs, 1);
        for _ in 0..8 {
            p.hear_dj(Some(false));
            assert!(p.hear_dj(Some(true)).is_empty());
        }
        p.hear_dj(Some(false));
        assert_eq!(p.hear_dj(Some(true)), ["headphones"]);
    }

    #[test]
    fn every_item_can_be_earned() {
        let known = ["tracks", "seconds", "nightSeconds", "wallpapers", "bestStreak", "signals", "repairs", "turns", "photos", "naps", "hides", "stares", "shuffled", "loops", "djs", "notes", "pets", "stations", "shakes", "drums", "twangs", "mercies", "models", "wrecks",
            "xmasTracks", "xmasSeconds", "xmasDays", "flakes", "xmasShakes", "carols", "midnights"];
        for item in ITEMS.iter() {
            assert!(known.contains(&item.stat.as_str()) && item.need > 0.0, "{}", item.id);
        }
        assert!(ITEMS.iter().filter(|i| i.stat == "models" || i.stat == "wrecks").all(|i| i.need <= (MODELS.len() - 1) as f64));
    }

    #[test]
    fn icons_are_9_by_9() {
        for item in ITEMS.iter() {
            assert!(item.icon.len() == 9 && item.icon.iter().all(|row| row.len() == 9), "{}", item.id);
        }
    }
}
