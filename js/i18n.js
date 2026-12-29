'use strict';
// ───────────────────────── Языки: английский (по умолчанию), украинский, русский ─────────────────────────
// Исходные тексты в коде русские, они же служат ключами. Строка словаря: русский | английский | украинский.
// tr('текст') переводит строку, tr`Порт ${имя}` — шаблон: ключ «Порт {0}», подставленные имена переводятся сами.
const DICT_TEXT = `
Чёрный флаг над лагуной | Black Flag over the Lagoon | Чорний прапор над лагуною

Корпус | Hull | Корпус
Команда | Crew | Команда
Снасти и паруса | Rigging and sails | Снасті й вітрила
Трюм | Hold | Трюм
Золото | Gold | Золото
Паруса | Sails | Вітрила
Захватить кораблей | Capture ships | Захопити кораблів
Левый борт | Port side | Лівий борт
Правый борт | Starboard | Правий борт
Кому: | To: | Кому:
Цель: | Target: | Ціль:
Наши: | Ours: | Наші:
Враги: | Enemies: | Вороги:
рубить цепи и отойти | cut the chains and break off | рубати ланцюги й відійти
Время ×1 | Time ×1 | Час ×1
Время ×{0} | Time ×{0} | Час ×{0}
паруса · | sails · | вітрила ·
руль | helm | стерно
ЛКМ | LMB | ЛКМ
ПКМ | RMB | ПКМ
Пробел | Space | Пробіл
Мышь | Mouse | Миша
залп по прицелу | fire at the crosshair | залп по прицілу
держать или | hold, or | тримати або
прицел из-за борта | aim over the side | приціл з-за борту
ядра, книппели, картечь | round, chain, grape shot | ядра, книпелі, картеч
залп левым / правым бортом | fire port / starboard | залп лівим / правим бортом
абордаж, порт, десант · | board, port, landing · | абордаж, порт, десант ·
где порт | find a port | де порт
приказ эскадре · | squadron orders · | наказ ескадрі ·
карта · | map · | карта ·
флаг | flag | прапор
ускорить время: ×3, ×6 | speed up time: ×3, ×6 | прискорити час: ×3, ×6
время суток · | time of day · | час доби ·
звук · | sound · | звук ·
пауза | pause | пауза

Топите чужие корабли бортовыми залпами или берите их на абордаж. Захватите пять, и корона пришлёт за вами свой флагман. Награбленное продавайте в пиратских портах: там же ремонт, матросы и капитаны. Чужие города можно брать штурмом. | Sink ships with your broadsides or board them. Capture five and the Crown will send its flagship after you. Sell your plunder in pirate ports, where you will also find repairs, sailors and captains. Enemy towns can be taken by storm. | Топіть чужі кораблі бортовими залпами або беріть їх на абордаж. Захопіть п’ять, і корона пришле по вас свій флагман. Награбоване продавайте в піратських портах: там само ремонт, матроси й капітани. Чужі міста можна брати штурмом.
поставить / убрать паруса | set / furl sails | поставити / прибрати вітрила
обзор и прицел | look around and aim | огляд і приціл
или | or | або
бортовой залп | fire a broadside | бортовий залп
ядра по корпусу, книппели по парусам, картечь по команде | round shot for hulls, chain shot for sails, grapeshot for crews | ядра по корпусу, книпелі по вітрилах, картеч по команді
абордаж, если корпус врага ниже 50% или команда ниже 40% | board when the enemy hull is below 50% or the crew below 40% | абордаж, якщо корпус ворога нижче 50% або команда нижче 40%
у причала: войти в порт, | at a pier: enter port, | біля причалу: увійти в порт,
показать ближайший | show the nearest one | показати найближчий
ускорить время, при угрозе оно само замедлится | speed up time; it slows down by itself when danger is near | прискорити час, у разі загрози він сам сповільниться
карта: города, курс, торговые маршруты | map: towns, course, trade routes | карта: міста, курс, торгові шляхи
приказ кораблям эскадры | give orders to your squadron | наказ кораблям ескадри
поднять торговый флаг, чтобы подойти ближе | fly a merchant flag to get closer | підняти торговий прапор, щоб підійти ближче
у чужого причала: десант, когда форт подавлен | at an enemy pier: land troops once the fort is silenced | біля чужого причалу: десант, коли форт придушено
Рисуем карту… | Drawing the map… | Малюємо карту…
Поднять паруса | Set sail | Підняти вітрила
Ошибка | Error | Помилка
Не удалось запустить игру. | The game could not start. | Не вдалося запустити гру.
Потерян контекст WebGL. Обновите страницу. | The WebGL context was lost. Reload the page. | Втрачено контекст WebGL. Оновіть сторінку.
Браузер не поддерживает WebGL2. | This browser does not support WebGL2. | Браузер не підтримує WebGL2.
Видеокарта не поддерживает рендер в HDR-текстуры (EXT_color_buffer_float). | The graphics card cannot render to HDR textures (EXT_color_buffer_float). | Відеокарта не підтримує рендер у HDR-текстури (EXT_color_buffer_float).

Корабль ваш! | The ship is yours! | Корабель ваш!
Как поделить команду | Split the crew | Як поділити команду
Сколько матросов перейдёт на захваченный корабль | How many sailors move to the captured ship | Скільки матросів перейде на захоплений корабель
Взять в эскадру | Add to the squadron | Взяти в ескадру
Сделать флагманом | Make it the flagship | Зробити флагманом
Разграбить и затопить | Plunder and scuttle | Пограбувати й затопити
К причалу | Back to the pier | До причалу
Выйти в море | Put to sea | Вийти в море
Десант: | Landing party: | Десант:
Гарнизон: | Garrison: | Гарнізон:
Отступить на корабль | Retreat to the ship | Відступити на корабель
Карта | Map | Карта
Закрыть | Close | Закрити
Откуда | From | Звідки
Куда | To | Куди
Проложить курс | Plot a course | Прокласти курс
Снять курс | Clear the course | Скасувати курс
Торговые маршруты | Trade routes | Торгові шляхи
пиратский порт | pirate port | піратський порт
чужой город | enemy town | чуже місто
разграблен | sacked | розграбовано
купцы | merchants | купці
Пауза | Paused | Пауза
Море подождёт. | The sea will wait. | Море зачекає.
Продолжить | Continue | Продовжити
Корабль на дне | Your ship is lost | Корабель на дні
Начать заново | Start again | Почати знову
Море принадлежит вам | The sea is yours | Море належить вам
Плавать дальше | Keep sailing | Плавати далі

Шлюп | Sloop | Шлюп
Бриг | Brig | Бриг
Галеон | Galleon | Галеон
Верфь | Shipyard | Верф
Таверна | Tavern | Таверна
Рынок | Market | Ринок
Мария Ветер | Maria Gale | Марія Вітер
Бешеный Том | Mad Tom | Скажений Том
Одноглазый Хуан | One-Eyed Juan | Одноокий Хуан
Рыжая Бет | Red Beth | Руда Бет
Старый Ван Дейк | Old Van Dyke | Старий Ван Дейк
Железный Олаф | Iron Olaf | Залізний Олаф
Боцман Нгози | Bosun Ngozi | Боцман Нгозі
Хитрый Соломон | Sly Solomon | Хитрий Соломон
Попутный ветер | Fair wind | Попутний вітер
корабль идёт на 20% быстрее | the ship sails 20% faster | корабель іде на 20% швидше
Беглый огонь | Rapid fire | Швидкий вогонь
пушки заряжают на 25% быстрее | guns reload 25% faster | гармати заряджають на 25% швидше
Меткий глаз | Keen eye | Влучне око
разброс ядер вдвое меньше | shot spread is halved | розкид ядер удвічі менший
Гроза абордажа | Boarding terror | Гроза абордажу
в рукопашной команда дерётся в полтора раза сильнее | the crew fights 50% harder hand to hand | у рукопашній команда б’ється в півтора раза сильніше
Крутой разворот | Hard turn | Крутий розворот
корабль поворачивает на 35% быстрее | the ship turns 35% faster | корабель повертає на 35% швидше
Крепкий борт | Stout hull | Міцний борт
корпус получает на 25% меньше урона | the hull takes 25% less damage | корпус отримує на 25% менше шкоди
Золотые руки | Golden hands | Золоті руки
паруса ставят вдвое быстрее и чинят прямо в море | sails are set twice as fast and mended at sea | вітрила ставлять удвічі швидше й лагодять просто в морі
Нюх на золото | Nose for gold | Нюх на золото
груз продаётся на 40% дороже, а ремонт и наём на 20% дешевле | cargo sells for 40% more, repairs and hiring cost 20% less | вантаж продається на 40% дорожче, а ремонт і найм на 20% дешевші
Серебро | Silver | Срібло
Пряности | Spices | Прянощі
Ткани | Cloth | Тканини
Табак | Tobacco | Тютюн
Ром | Rum | Ром
Сахар | Sugar | Цукор
Тортуга | Tortuga | Тортуга
Порт-Ройал | Port Royal | Порт-Роял
Нассау | Nassau | Нассау
Сен-Мари | Sainte-Marie | Сен-Марі
Рока-Негра | Roca Negra | Рока-Негра
Кампече | Campeche | Кампече
Старый Свет | the Old World | Старий Світ

Непреклонный | Inflexible | Непохитний
Виктория | Victoria | Вікторія
Король Георг | King George | Король Георг
Гром | Thunderer | Грім
Гордость Короны | Pride of the Crown | Гордість Корони
Аякс | Ajax | Аякс
Юнона | Juno | Юнона
Толстая Марта | Fat Martha | Товста Марта
Золотой Лев | Golden Lion | Золотий Лев
Санта-Клара | Santa Clara | Санта-Клара
Удача купца | Merchant’s Luck | Удача купця
Пряный ветер | Spice Wind | Пряний вітер
Изабелла | Isabella | Ізабелла
Кровавая Мэри | Bloody Mary | Кривава Мері
Висельник | Gallows Bird | Вішальник
Чёрный Клык | Black Fang | Чорне Ікло
Месть вдовы | Widow’s Revenge | Помста вдови
Скорпион | Scorpion | Скорпіон
Морской волк | Sea Wolf | Морський вовк
Чёрная Каракатица | Black Cuttlefish | Чорна Каракатиця
Несокрушимый | Indestructible | Незламний

Ядра | Round shot | Ядра
Книппели | Chain shot | Книпелі
Картечь | Grapeshot | Картеч
корпус | hull | корпус
паруса | sails | вітрила
команда | crew | команда
{0} · {1} м | {0} · {1} m | {0} · {1} м

Мель! Уводите нос от берега | Shallows! Turn the bow away from the shore | Мілина! Відводьте ніс від берега
Залп выдал нас: над кораблём чёрный флаг | Our broadside gave us away: the black flag is up | Залп виказав нас: над кораблем чорний прапор
Мы попали по своему: «{0}»! | We hit our own ship: «{0}»! | Ми влучили у свого: «{0}»!
«{0}» задел нас своим залпом | «{0}» caught us with its broadside | «{0}» зачепив нас своїм залпом
«{0}» попал по своему: «{1}» | «{0}» hit a friendly ship: «{1}» | «{0}» влучив у свого: «{1}»
«{0}» теряет ход: паруса изорваны | «{0}» is losing speed: its sails are in tatters | «{0}» втрачає хід: вітрила подерті
Наши паруса изорваны: ход упал, починить их можно в порту | Our sails are in tatters and we are slower. A port can mend them | Наші вітрила подерті: хід упав, полагодити їх можна в порту
по нам стреляют | we are under fire | по нас стріляють
«{0}» под огнём | «{0}» is under fire | «{0}» під вогнем
«{0}» ослаблен — подойдите вплотную и жмите F | «{0}» is weakened. Come alongside and press F | «{0}» ослаблений: підійдіть упритул і тисніть F
«{0}» потоплен своими же ядрами | «{0}» was sunk by friendly fire | «{0}» потоплений своїми ж ядрами
«{0}» идёт ко дну. Подберите груз! | «{0}» is going down. Pick up the cargo! | «{0}» іде на дно. Підберіть вантаж!
Кошелёк охотника наш: +{0} золотых | The hunter’s purse is ours: +{0} gold | Гаманець мисливця наш: +{0} золотих
Флагман потерян! Вы перебрались на «{0}» | Flagship lost! You moved to «{0}» | Флагман втрачено! Ви перебралися на «{0}»
С кораблём утонула часть груза, мест: {0} | Part of the cargo went down with the ship: {0} | З кораблем потонула частина вантажу, місць: {0}
Подойдите ближе для абордажа | Come closer to board | Підійдіть ближче для абордажу
Враг ещё силён: разбейте корпус или выбейте команду картечью | The enemy is still strong: batter the hull or thin the crew with grapeshot | Ворог ще сильний: розбийте корпус або вибийте команду картеччю
Обман раскрыт: мы поднимаем чёрный флаг | The ruse is up: we raise the black flag | Обман розкрито: ми піднімаємо чорний прапор
Гарпуны к бою! Берём на абордаж | Harpoons ready! We are boarding | Гарпуни до бою! Беремо на абордаж
Борт к борту! Команда пошла на палубу | Side by side! The crew storms the deck | Борт до борту! Команда пішла на палубу
Абордаж отбит! Отступаем | Boarding repelled! We fall back | Абордаж відбито! Відступаємо
Цепи перерублены, отходим | Chains cut, we are breaking off | Ланцюги перерубані, відходимо
Захвачен «{0}»! В казне {1} золотых | «{0}» captured! Its chest holds {1} gold | «{0}» захоплено! У скарбниці {1} золотих
«{0}» поднимает чёрный флаг и идёт за вами | «{0}» raises the black flag and follows you | «{0}» піднімає чорний прапор і йде за вами
Новый флагман — «{0}» | New flagship: «{0}» | Новий флагман: «{0}»
Пушки сняты и проданы: +{0} золотых | Guns removed and sold: +{0} gold | Гармати зняті й продані: +{0} золотих
Трюм полон: груз на {0} мест пришлось бросить. Пора в порт | The hold is full: {0} units of cargo were left behind. Time to visit a port | Трюм повний: вантаж на {0} місць довелося кинути. Час у порт
Трюм почти полон, пора продавать груз в порту | The hold is almost full, time to sell cargo in port | Трюм майже повний, час продавати вантаж у порту
Корона выслала за вами свой флагман. Есть две минуты: чинитесь и набирайте людей | The Crown has sent its flagship after you. You have two minutes to repair and hire hands | Корона вислала по вас свій флагман. Є дві хвилини: лагодьтеся й набирайте людей
На горизонте флагман короны — «Несокрушимый»! Потопите или захватите его | The Crown’s flagship «Indestructible» is on the horizon! Sink it or capture it | На обрії флагман корони «Незламний»! Потопіть або захопіть його
на хвосте «{0}» | «{0}» is chasing us | на хвості «{0}»
идёт абордаж | boarding in progress | триває абордаж
бой только что стих, ещё {0} с | the fight has only just ended, wait {0} s | бій щойно вщух, ще {0} с
«{0}» остаётся за кормой | «{0}» falls astern | «{0}» лишається за кормою
«{0}» спешит на помощь | «{0}» is rushing to help | «{0}» поспішає на допомогу
увидел чёрный флаг и уходит | has seen the black flag and is running | побачив чорний прапор і тікає
отступает | is retreating | відступає
«{0}» идёт на вас в атаку | «{0}» is coming to attack you | «{0}» іде на вас в атаку
Цель вне сектора: разверните корабль бортом | Target outside the arc: turn your side towards it | Ціль поза сектором: розверніть корабель бортом
«{0}» атакует | «{0}» is attacking | «{0}» атакує
рядом чужой форт, {0} | an enemy fort is near, {0} | поруч чужий форт, {0}
шторм | storm | шторм
рядом «{0}» | «{0}» is near | поруч «{0}»
впереди край карты | the edge of the map is ahead | попереду край карти
впереди мель | shallows ahead | попереду мілина
рядом порт {0} | the port of {0} is near | поруч порт {0}
Сейчас время не ускорить: {0} | Time cannot be sped up now: {0} | Зараз час не прискорити: {0}
Время снова обычное: {0} | Time is back to normal: {0} | Час знову звичайний: {0}
Подобрали уцелевших, людей в команде больше на {0} | Survivors picked up, crew +{0} | Підібрали вцілілих, людей у команді більше на {0}
Подобрали уцелевших: на борту и так тесно | Survivors picked up, but the ship is already full | Підібрали вцілілих: на борту й так тісно
«{0}» поднял груз: {1} {2} | «{0}» recovered cargo: {1} {2} | «{0}» підняв вантаж: {1} {2}
«{0}» подобрал уцелевших, людей в команде больше на {1} | «{0}» picked up survivors, crew +{1} | «{0}» підібрав уцілілих, людей у команді більше на {1}
идёт за грузом | fetching cargo | іде по вантаж
Бочки | Powder kegs | Бочки
Браузер рисует без видеокарты, поэтому игра будет сильно тормозить. Включите аппаратное ускорение в настройках браузера и перезапустите его. | Your browser is drawing without the graphics card, so the game will be very slow. Turn on hardware acceleration in the browser settings and restart it. | Браузер малює без відеокарти, тому гра сильно гальмуватиме. Увімкніть апаратне прискорення в налаштуваннях браузера й перезапустіть його.
за корму · {0} из {1} | astern · {0} of {1} | за корму · {0} з {1}
готовим, ещё {0} с | preparing, {0} s left | готуємо, ще {0} с
порох · {0} м | powder · {0} m | порох · {0} м
рядом пороховая бочка | a powder keg is near | поруч порохова бочка
пороховая бочка за корму | drop a powder keg astern | порохова бочка за корму
сбросить за корму пороховую бочку | drop a powder keg astern | скинути за корму порохову бочку
Бочек не осталось: новую снарядят через {0} с | No kegs left: the next one will be ready in {0} s | Бочок не лишилося: нову споряджать через {0} с
Бочка за кормой! Она рванёт, когда к ней подойдут, или сама через полминуты | Keg away! It blows when a ship comes near, or by itself after half a minute | Бочка за кормою! Вона вибухне, коли до неї підійдуть, або сама за пів хвилини
«{0}» сбрасывает за корму пороховые бочки! Обходите их | «{0}» is dropping powder kegs astern! Steer around them | «{0}» скидає за корму порохові бочки! Обходьте їх
Вокруг горит вода: уводите корабль из огня | The water is burning: steer out of the fire | Навколо горить вода: виводьте корабель із вогню
Нас накрыло взрывом бочки! | A powder keg went off beside us! | Нас накрило вибухом бочки!
«{0}» погиб от взрыва бочки | «{0}» was destroyed by a powder keg | «{0}» загинув від вибуху бочки
Бочка рванула у борта «{0}» | A keg blew up beside «{0}» | Бочка вибухнула біля борту «{0}»
Парусный мастер | Sailmaker | Вітрильний майстер
цвет парусов, от {0} золотых | sail colours from {0} gold | колір вітрил, від {0} золотих
Красим паруса корабля «{0}». Чем он больше, тем дороже ткань. Череп остаётся на флаге. | Dyeing the sails of «{0}». The bigger the ship, the costlier the cloth. The skull stays on the flag. | Фарбуємо вітрила корабля «{0}». Що він більший, то дорожча тканина. Череп лишається на прапорі.
Пока поднят торговый флаг, паруса скрыты под купеческими. | While the merchant flag is up, merchant sails are shown instead. | Поки піднято торговий прапор, видно купецькі вітрила.
сейчас | current | зараз
Вся эскадра: {0} | Whole squadron: {0} | Уся ескадра: {0}
Чёрный | Black | Чорний
Белый | White | Білий
Песочный | Sand | Пісочний
Багровый | Crimson | Багряний
Зелёный | Green | Зелений
Синий | Blue | Синій
Бирюзовый | Teal | Бірюзовий
Золотой | Gold | Золотий
Пурпурный | Purple | Пурпуровий
Груз поднят: {0} {1} | Cargo recovered: {0} {1} | Вантаж піднято: {0} {1}
Трюм полон: продайте груз в порту | The hold is full: sell cargo in port | Трюм повний: продайте вантаж у порту

Форт {0} | Fort {0} | Форт {0}
форт {0} | fort {0} | форт {0}
Форт «{0}» подавлен! Идите к причалу и высаживайте десант | Fort «{0}» is silenced! Head for the pier and land your men | Форт «{0}» придушено! Ідіть до причалу й висаджуйте десант
{0} поднимает тревогу! | {0} raises the alarm! | {0} здіймає тривогу!
«{0}» спешит на помощь городу | «{0}» is rushing to defend the town | «{0}» поспішає на допомогу місту
{0} отстроился: форт снова в строю | {0} has rebuilt: its fort is back in action | {0} відбудувався: форт знову в строю
Гарнизон «{0}» вернулся к пушкам | The garrison of «{0}» is back at its guns | Гарнізон «{0}» повернувся до гармат
{0}: чужой город. Под торговым флагом форт пока молчит | {0}: an enemy town. The fort holds its fire while you fly a merchant flag | {0}: чуже місто. Під торговим прапором форт поки мовчить
{0}: чужой город. Ближе 200 м форт откроет огонь | {0}: an enemy town. The fort opens fire within 200 m | {0}: чуже місто. Ближче 200 м форт відкриє вогонь
Для десанта слишком мало людей | Too few men for a landing | Для десанту замало людей
{0}, потеряно людей: {1}. Уходите, пока форт перезаряжает пушки | {0}, men lost: {1}. Get away while the fort is reloading | {0}, втрачено людей: {1}. Відходьте, поки форт перезаряджає гармати
Десант отступил | The landing party retreated | Десант відступив
Десант разбит | The landing party was beaten | Десант розбито
Эскадре | Squadron | Ескадрі
«{0}»: приказ выполнен, возвращаюсь в строй | «{0}»: order carried out, returning to formation | «{0}»: наказ виконано, повертаюся в стрій
«{0}»: «{1}» ослаблен, можно брать | «{0}»: «{1}» is weakened and ready to board | «{0}»: «{1}» ослаблений, можна брати
«{0}»: «{1}» теряет ход | «{0}»: «{1}» is losing speed | «{0}»: «{1}» втрачає хід
«{0}» берёт на абордаж «{1}» | «{0}» is boarding «{1}» | «{0}» бере на абордаж «{1}»
«{0}» захватил «{1}»: он идёт за вами, в казне {2} золотых | «{0}» captured «{1}»: it now follows you, {2} gold in its chest | «{0}» захопив «{1}»: він іде за вами, у скарбниці {2} золотих
«{0}» захватил и затопил «{1}»: +{2} золотых | «{0}» captured and scuttled «{1}»: +{2} gold | «{0}» захопив і затопив «{1}»: +{2} золотих
Трюм полон: груз на {0} мест брошен | The hold is full: {0} units of cargo abandoned | Трюм повний: вантаж на {0} місць кинуто
«{0}»: абордаж отбит, отходим | «{0}»: boarding repelled, breaking off | «{0}»: абордаж відбито, відходимо
Курс проложен: {0}, {1} м | Course plotted: {0}, {1} m | Курс прокладено: {0}, {1} м
Прибыли: {0} | Arrived: {0} | Прибули: {0}

Атаковать | Attack | Атакувати
ослабить, не топить | weaken, do not sink | ослабити, не топити
атаковать | attack | атакувати
атакует | attacking | атакує
Догнать | Chase | Наздогнати
бить по парусам | aim for the sails | бити по вітрилах
догнать | chase | наздогнати
догоняет | chasing | наздоганяє
Уничтожить | Destroy | Знищити
стрелять до конца | fire until it sinks | стріляти до кінця
уничтожить | destroy | знищити
топит | sinking | топить
На абордаж | Board | На абордаж
ослабить и захватить | weaken and capture | ослабити й захопити
взять на абордаж | board | взяти на абордаж
берёт | boarding | бере
За мной | Follow me | За мною
держать строй | keep formation | тримати стрій
следовать за флагманом | follow the flagship | іти за флагманом
идёт за вами | following you | іде за вами
Стоять здесь | Hold here | Стояти тут
держать позицию | hold position | тримати позицію
держит позицию | holding position | тримає позицію
Действовать самим | Act freely | Діяти самим
как обычно | as usual | як завжди
действовать самостоятельно | act on your own | діяти самостійно

Надвигается шторм! Уберите паруса до трети, иначе их порвёт | A storm is coming! Reef the sails to a third or they will tear | Насувається шторм! Приберіть вітрила до третини, інакше їх порве
Шторм стихает, можно ставить паруса | The storm is easing, you can set sail again | Шторм стихає, можна ставити вітрила
Шторм рвёт паруса! Убирайте их, держите S | The storm is tearing the sails! Furl them, hold S | Шторм рве вітрила! Прибирайте їх, тримайте S
Волной смыло матроса за борт | A wave swept a sailor overboard | Хвилею змило матроса за борт
Впереди | Ahead | Попереду
Позади | Astern | Позаду
Слева | To port | Ліворуч
Справа | To starboard | Праворуч
{0} дрейфует груз с погибшего корабля{1} | {0}: cargo from a wreck is adrift{1} | {0} дрейфує вантаж із загиблого корабля{1}
, на обломках есть люди | , with survivors on the debris | , на уламках є люди
{0} «{1}» нападает на «{2}». Место отмечено на карте (M) | {0}: «{1}» is attacking «{2}». The spot is marked on the map (M) | {0} «{1}» нападає на «{2}». Місце позначено на карті (M)
{0} за горизонтом слышна канонада. Место отмечено на карте (M) | {0}: gunfire beyond the horizon. The spot is marked on the map (M) | {0} за обрієм чути канонаду. Місце позначено на карті (M)
Слух: конвой с серебром идёт из порта {0} в {1}. Он отмечен на карте (M) | Rumour: a silver convoy is sailing from {0} to {1}. It is marked on the map (M) | Чутка: конвой зі сріблом іде за маршрутом {0} – {1}. Його позначено на карті (M)
За вашу голову назначена награда! «{0}» идёт по следу | There is a price on your head! «{0}» is on your trail | За вашу голову призначено нагороду! «{0}» іде слідом
Поздно менять флаг: «{0}» уже нас узнал | Too late to change flags: «{0}» has already recognised us | Пізно міняти прапор: «{0}» уже нас упізнав
Поднят торговый флаг: подходите ближе, до первого залпа нас примут за купца | Merchant flag raised: get closer, they will take us for a trader until the first shot | Піднято торговий прапор: підходьте ближче, до першого залпу нас вважатимуть купцем
Поднят чёрный флаг | Black flag raised | Піднято чорний прапор
«{0}» спускает флаг и сдаётся! Подойдите вплотную и жмите F | «{0}» strikes its colours! Come alongside and press F | «{0}» спускає прапор і здається! Підійдіть упритул і тисніть F
«{0}» снова поднял паруса и уходит | «{0}» has set sail again and is leaving | «{0}» знову підняв вітрила й відходить

{0} в {1} раза | {1}× {0} | {0} в {1} раза
залп мощнее | stronger broadside | залп потужніший
залп слабее | weaker broadside | залп слабший
поворачивает быстрее | faster turning | повертає швидше
поворачивает медленнее | slower turning | повертає повільніше
«{0}» ваш! | «{0}» is yours! | «{0}» ваш!
{0}, {1} {2} на борт. В казне {3} золотых, в трюме {4}. У вас свободно {5} мест из {6}. | {0}, {1} {2} per side. {3} gold in the chest, in the hold: {4}. You have {5} of {6} cargo units free. | {0}, {1} {2} на борт. У скарбниці {3} золотих, у трюмі {4}. У вас вільно {5} місць із {6}.
орудия | guns | гармати
орудий | guns | гармат
Не хватает людей: нужно хотя бы 6 матросов на два корабля. | Not enough men: two ships need at least 6 sailors. | Бракує людей: потрібно щонайменше 6 матросів на два кораблі.
В эскадре уже четыре корабля, больше не удержать. | The squadron already has four ships, you cannot control more. | В ескадрі вже чотири кораблі, більше не втримати.
Пойдёт за вами и будет сражаться. Для груза прибавится {0} мест. | It will follow you and fight. Adds {0} cargo units. | Піде за вами й битиметься. Для вантажу додасться {0} місць.
Вся команда и капитан перейдут на него, старый корабль придётся затопить. | The whole crew and captain move over, and the old ship is scuttled. | Уся команда й капітан перейдуть на нього, старий корабель доведеться затопити.
Трюм {0}, корпус {1}, орудий на борт {2}. Сейчас у вас: {3}, {4} и {5}.{6} | Hold {0}, hull {1}, guns per side {2}. Yours now: {3}, {4} and {5}.{6} | Трюм {0}, корпус {1}, гармат на борт {2}. Зараз у вас: {3}, {4} і {5}.{6}
По сравнению с вашим: {0}. | Compared with yours: {0}. | Порівняно з вашим: {0}.
{0} золотых за снятые пушки. Вся команда останется с вами. | {0} gold for the guns. Your whole crew stays with you. | {0} золотих за зняті гармати. Уся команда залишиться з вами.
Захвачено: {0}. Потоплено: {1}. Золота на дне: {2}. | Captured: {0}. Sunk: {1}. Gold lost to the deep: {2}. | Захоплено: {0}. Потоплено: {1}. Золота на дні: {2}.
Флагман короны повержен. Захвачено: {0}, потоплено: {1}, золота: {2}. | The Crown’s flagship is beaten. Captured: {0}, sunk: {1}, gold: {2}. | Флагман корони повержено. Захоплено: {0}, потоплено: {1}, золота: {2}.
Торговец рядом. Подойдите бортом и дайте залп | A merchant is near. Turn your side to it and fire | Торговець поруч. Підійдіть бортом і дайте залп
«{0}»: {1} из {2} | «{0}»: {1} of {2} | «{0}»: {1} з {2}
{0} золотых | {0} gold | {0} золотих
{0}{1} · корпус {2}% | {0}{1} · hull {2}% | {0}{1} · корпус {2}%
, флагман | , flagship | , флагман
Трюм эскадры | Squadron hold | Трюм ескадри
вы перейдёте на него | you will move to it | ви перейдете на нього
сначала продайте груз | sell some cargo first | спершу продайте вантаж
ремонт: {0} золотых | repairs: {0} gold | ремонт: {0} золотих
корабли целы | ships are sound | кораблі цілі
не хватает {0} матросов | short of crew: {0} | бракує матросів: {0}
матросы и капитаны | sailors and captains | матроси й капітани
груз на {0} золотых | cargo worth {0} gold | вантаж на {0} золотих
трюм пуст | the hold is empty | трюм порожній
Чем больше корабль, тем дороже ремонт. | The bigger the ship, the costlier the repair. | Що більший корабель, то дорожчий ремонт.
Все корабли в полном порядке. | All ships are in perfect order. | Усі кораблі в повному порядку.
корпус {0}%, паруса {1}% | hull {0}%, sails {1}% | корпус {0}%, вітрила {1}%
Починить | Repair | Полагодити
на {0} из {1} золотых | {0} of {1} gold | на {0} з {1} золотих
цел | sound | цілий
Починить всю эскадру | Repair the whole squadron | Полагодити всю ескадру
Готовы пойти в море: {0}. Матрос просит {1} золотых. Новые люди собираются, пока вы плаваете. | Ready to go to sea: {0}. A sailor asks {1} gold. New hands gather while you are sailing. | Готові піти в море: {0}. Матрос просить {1} золотих. Нові люди збираються, поки ви плаваєте.
Все, кто хотел, уже нанялись. Новые люди соберутся, пока вы плаваете. Есть ещё другие порты. | Everyone willing has already signed on. New hands will gather while you are sailing. There are other ports too. | Усі, хто хотів, уже найнялися. Нові люди зберуться, поки ви плаваєте. Є ще інші порти.
людей нет | no one left | людей немає
Нанять {0} | Hire {0} | Найняти {0}
полная | full | повна
команда {0} из {1} | crew {0} of {1} | команда {0} з {1}
Капитаны | Captains | Капітани
На корабле «{0}» служит {1}. {2}: {3}. Новый капитан займёт это место. | {1} serves on «{0}». {2}: {3}. A new captain would take this place. | На кораблі «{0}» служить {1}. {2}: {3}. Новий капітан займе це місце.
На корабле «{0}» капитана пока нет. | «{0}» has no captain yet. | На кораблі «{0}» капітана поки немає.
Нанять | Hire | Найняти
Свободных капитанов нет. Следующий появится примерно через {0} мин плавания. | No captains available. The next one will turn up after about {0} min at sea. | Вільних капітанів немає. Наступний з’явиться приблизно через {0} хв плавання.
Занято {0} мест из {1}. Цены в каждом порту свои. | {0} of {1} cargo units used. Prices differ from port to port. | Зайнято {0} місць із {1}. Ціни в кожному порту свої.
по {0} золотых{1} | {0} gold each{1} | по {0} золотих{1}
, здесь дорого | , a high price here | , тут дорого
, здесь дёшево | , a low price here | , тут дешево
Продать | Sell | Продати
Продать всё | Sell everything | Продати все
Продавать нечего. Груз берут с захваченных кораблей и из ящиков на воде. | Nothing to sell. Cargo comes from captured ships and floating crates. | Продавати нічого. Вантаж беруть із захоплених кораблів і з ящиків на воді.
Звук выключен | Sound off | Звук вимкнено
Звук включён | Sound on | Звук увімкнено
Порт закрыт: {0} | Port closed: {0} | Порт закрито: {0}
Ремонт и наём только в пиратском порту. Ближайший: {0}, {1} м | Repairs and hiring only in a pirate port. The nearest: {0}, {1} m | Ремонт і найм лише в піратському порту. Найближчий: {0}, {1} м
абордаж | boarding | абордаж
в бою | fighting | у бою
нужен порт | needs a port | потрібен порт
отстал, {0} м | fell behind, {0} m | відстав, {0} м
в строю | in formation | у строю
{0}, {1} {2} на борт | {0}, {1} {2} per side | {0}, {1} {2} на борт
перезарядка {0} с | reload {0} s | перезаряджання {0} с
ход до {0}% | speed up to {0}% | хід до {0}%
заряжаем {0} с | loading {0} s | заряджаємо {0} с
Флагман короны через {0}:{1} | Crown flagship in {0}:{1} | Флагман корони через {0}:{1}
Цель: «Несокрушимый» | Target: «Indestructible» | Ціль: «Незламний»
Свободное плавание | Free sailing | Вільне плавання
Край карты: разворачивайтесь | Edge of the map: turn around | Край карти: розвертайтеся
Гарпуны! | Harpoons! | Гарпуни!
Подтягиваем корабль | Hauling the ship in | Підтягуємо корабель
Абордаж! | Boarding! | Абордаж!
F: высадить десант ({0} против {1}) | F: land troops ({0} against {1}) | F: висадити десант ({0} проти {1})
Форт молчит: подойдите к концу причала | The fort is silent: approach the end of the pier | Форт мовчить: підійдіть до кінця причалу
{0}: форт {1}%. Подавите пушки, потом высаживайтесь | {0}: fort {1}%. Silence the guns, then land | {0}: форт {1}%. Придушіть гармати, потім висаджуйтеся
F: войти в порт {0} | F: enter port {0} | F: увійти в порт {0}
F: на абордаж! | F: board! | F: на абордаж!
Подойдите вплотную для абордажа | Come alongside to board | Підійдіть упритул для абордажу
Корпус врага {0}%, команда {1}%: для абордажа нужен корпус ниже 50% или команда ниже 40% | Enemy hull {0}%, crew {1}%: to board, the hull must be below 50% or the crew below 40% | Корпус ворога {0}%, команда {1}%: для абордажу потрібен корпус нижче 50% або команда нижче 40%
Город взят! | The town is taken! | Місто взято!
Десант пошёл! | The landing begins! | Десант пішов!
Бой на набережной | Fighting on the waterfront | Бій на набережній
Шторм рвёт паруса: убирайте! | The storm is tearing the sails: furl them! | Шторм рве вітрила: прибирайте!
Шторм: паруса убраны вовремя | Storm: sails furled in time | Шторм: вітрила прибрано вчасно
под торговым флагом | under a merchant flag | під торговим прапором
{0} м · команда {1}{2}{3} | {0} m · crew {1}{2}{3} | {0} м · команда {1}{2}{3}
· паруса {0}% | · sails {0}% | · вітрила {0}%
· сдался | · surrendered | · здався
· охотник | · hunter | · мисливець
· убегает | · fleeing | · тікає
· атакует | · attacking | · атакує
· в бою | · fighting | · у бою
{0}{1} · {2} м | {0}{1} · {2} m | {0}{1} · {2} м
курс · | course · | курс ·
порт | port | порт
форт подавлен | fort silenced | форт придушено
форт {0}% | fort {0}% | форт {0}%
{0} м{1} | {0} m{1} | {0} м{1}
· предел | · maximum | · межа
вне сектора орудий | outside the firing arc | поза сектором гармат
на линии огня свой: «{0}» | friendly ship in the line of fire: «{0}» | на лінії вогню свій: «{0}»
{0} {1} с | {0} {1} s | {0} {1} с
смена снаряда | changing shot | зміна снаряда
перезарядка | reloading | перезаряджання
остров на пути ядер | an island blocks the shot | острів на шляху ядер
{0} м, предел | {0} m, maximum | {0} м, межа
{0} м | {0} m | {0} м
ветер | wind | вітер
Приказывать некому: захватите корабль и возьмите его в эскадру | No one to command: capture a ship and add it to the squadron | Наказувати нікому: захопіть корабель і візьміть його в ескадру
Не вижу цели: поверните взгляд на врага | No target in sight: look towards an enemy | Не бачу цілі: поверніть погляд на ворога
вся эскадра | the whole squadron | уся ескадра
{0}, {1} м | {0}, {1} m | {0}, {1} м
нет врагов рядом | no enemies nearby | немає ворогів поруч
цель приказа | order target | ціль наказу
{0} взят! | {0} is taken! | {0}: місто взято!
Золото: {0} | Gold: {0} | Золото: {0}
В трюм погружено: {0} | Loaded into the hold: {0} | У трюм завантажено: {0}
Трюм уже был полон | The hold was already full | Трюм уже був повний
К вам примкнуло людей: {0} | Men who joined you: {0} | До вас пристало людей: {0}
Команда и так в сборе | The crew is already complete | Команда й так у зборі
Погибло при штурме: {0} | Lost in the assault: {0} | Загинуло під час штурму: {0}
Не поместилось груза на {0} мест | Cargo that did not fit: {0} units | Не вмістилося вантажу на {0} місць
(чужой) | (enemy) | (чуже)
(пиратский) | (pirate) | (піратський)
Мой корабль | My ship | Мій корабель
Выберите город | Choose a town | Виберіть місто
Щёлкните по городу на карте или выберите его в списке. | Click a town on the map or pick it from the list. | Клацніть місто на карті або виберіть його у списку.
Это один и тот же город. | This is the same town. | Це те саме місто.
Пути по воде нет. | There is no route by water. | Шляху водою немає.
Путь {0} м, около {1} на полных парусах, с ускорением ×6 около {2}. | Distance {0} m, about {1} under full sail, about {2} at ×6 time. | Шлях {0} м, близько {1} на повних вітрилах, з прискоренням ×6 близько {2}.
{0}: пиратский порт. Ремонт, матросы, капитаны и рынок. | {0}: a pirate port. Repairs, sailors, captains and a market. | {0}: піратський порт. Ремонт, матроси, капітани й ринок.
{0}: разграблен, оправится через {1}. | {0}: sacked, will recover in {1}. | {0}: розграбовано, оговтається через {1}.
{0}: чужой город. Форт {1} / {2}, орудий {3}, гарнизон {4}. Добыча: около {5} золотых и груз на {6} мест ({7}). | {0}: an enemy town. Fort {1} / {2}, guns {3}, garrison {4}. Loot: about {5} gold and {6} units of cargo ({7}). | {0}: чуже місто. Форт {1} / {2}, гармат {3}, гарнізон {4}. Здобич: близько {5} золотих і вантаж на {6} місць ({7}).
{0} · {1} м · купцов сейчас: {2} | {0} · {1} m · merchants now: {2} | {0} · {1} м · купців зараз: {2}
в Старый Свет | to the Old World | до Старого Світу
бой | battle | бій
конвой | convoy | конвой
Вы | You | Ви
500 м | 500 m | 500 м
`;
const LANGS = { en: 'English', uk: 'Українська', ru: 'Русский' }, DICT = new Map();
for (const l of DICT_TEXT.split('\n')) { const p = l.split(' | '); if (p.length === 3) DICT.set(p[0].trim(), { en: p[1].trim(), uk: p[2].trim() }); }

const Lang = {
  cur: (() => { try { const v = localStorage.getItem('pirates.lang'); return LANGS[v] ? v : 'en'; } catch (_) { return 'en'; } })(),
  nodes: [], onchange: null,
  // Пробелы по краям в словарь не входят и остаются как были
  find(s) { let d = DICT.get(s); if (d) return d[this.cur]; const c = s.trim(); d = c && c !== s && DICT.get(c); return d ? s.replace(c, () => d[this.cur]) : null; },
  quotes(s) { return this.cur === 'en' ? s.replace(/«/g, '“').replace(/»/g, '”') : s; },
  word(s) { if (typeof s !== 'string' || this.cur === 'ru') return s; const r = this.find(s); return this.quotes(r === null ? s : r); },
  get dot() { return this.cur === 'en' ? '.' : ','; },
  // Тексты из index.html: запоминаем русский исходник каждого узла
  collect() {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n; n = w.nextNode();) if (/[а-яё]/i.test(n.data) && !/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) { const src = n.data; this.nodes.push(() => { n.data = this.word(src); }); }
    for (const e of document.querySelectorAll('[aria-label]')) { const src = e.getAttribute('aria-label'); this.nodes.push(() => e.setAttribute('aria-label', this.word(src))); } const title = document.title; this.nodes.push(() => { document.title = this.word(title); });
    for (const box of document.querySelectorAll('.lang')) for (const k in LANGS) { const b = document.createElement('button'); b.type = 'button'; b.textContent = LANGS[k]; b.lang = k; b.onclick = () => { this.set(k); }; box.append(b); this.nodes.push(() => b.setAttribute('aria-pressed', k === this.cur)); }
  },
  apply() { document.documentElement.lang = this.cur; for (const f of this.nodes) f(); if (this.onchange) this.onchange(); },
  set(k) { if (!LANGS[k] || k === this.cur) return; this.cur = k; try { localStorage.setItem('pirates.lang', k); } catch (_) {} this.apply(); },
};
function tr(s, ...a) {
  if (!Array.isArray(s)) return Lang.word(s);
  let key = s[0]; for (let i = 0; i < a.length; i++) key += `{${i}}` + s[i + 1];
  return Lang.word(key).replace(/\{(\d+)\}/g, (_, i) => Lang.word(a[i]));
}
Lang.collect(); Lang.apply(); document.documentElement.classList.add('i18n');
