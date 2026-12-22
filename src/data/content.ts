export interface ToolItem {
  id: string;
  code: string;
  title: string;
  enTitle: string;
  status: 'ONLINE' | 'LOCAL';
  desc: string;
  actionTab?: 'timecode' | 'aspect' | 'reading';
}

export interface Essay {
  slug: string;
  no: string;
  date: string;
  category: '随笔' | '图文笔记';
  title: string;
  enTitle: string;
  readTime: string;
  excerpt: string;
  cover: string;
  coverCaption: string;
  paragraphs: string[];
}

export interface CinemaStage {
  label: string;
  enLabel: string;
  percent: number;
  state: 'DONE' | 'ACTIVE' | 'NEXT';
  note: string;
}

export interface CinemaFrame {
  id: string;
  code: string;
  title: string;
  category: 'STILLS' | 'BTS' | 'STORYBOARD' | 'LIGHTING';
  categoryLabel: string;
  date: string;
  camera: string;
  image: string;
  note: string;
}

export interface CinemaLog {
  day: string;
  date: string;
  title: string;
  phase: string;
  location: string;
  summary: string;
  body: string[];
  image: string;
}

export interface FramePhoto {
  id: string;
  no: string;
  title: string;
  src: string;
  width: number;
  height: number;
  camera: string;
  lens: string;
  focalLength: string;
  aperture: string;
  shutter: string;
  iso: string;
  whiteBalance: string;
  date: string;
  location: string;
  note: string;
}

export const SITE = {
  brand: 'BRUCE JINJI',
  cnName: '尽己',
  fullTitle: 'Bruce jinji 尽己',
  email: '',
  location: 'CHINA / CST +08:00',
  socials: [
    { label: 'GitHub', value: 'github.com/brucejinji' },
    { label: 'X / Twitter', value: '@brucejinji' },
    { label: 'Douban / Film', value: '尽己的片场笔记' },
  ],
};

export const MENU_ROUTES = [
  { href: '/', label: 'HOME', cn: '首页 · 个人介绍', index: '01', swatch: '#2E7BE8', pageId: 'home' },
  { href: '/about/', label: 'ABOUT', cn: '关于尽己', index: '02', swatch: '#5EA818', pageId: 'about' },
  { href: '/tools/', label: 'ARTIFACT', cn: '个人工具集', index: '03', swatch: '#CF1919', pageId: 'tools' },
  { href: '/gallery/', label: 'FRAME', cn: '相片', index: '04', swatch: '#24527E', pageId: 'gallery' },
  { href: '/writing/', label: 'WRITING', cn: '写作 · 文章与图片', index: '05', swatch: '#112255', pageId: 'writing' },
  { href: '/cinema/', label: 'CINEMA', cn: '电影制作', index: '06', swatch: '#090E28', pageId: 'cinema' },
  { href: '/guestbook/', label: 'GUESTBOOK', cn: '留言板', index: '07', swatch: '#050712', pageId: 'guestbook' },
  { href: '/contact/', label: 'CONTACT', cn: '联系方式', index: '08', swatch: '#04050B', pageId: 'contact' },
];

export const ABOUT_PROFILE = {
  headline: 'Bruce jinji 尽己',
  tagline: '梦想做一名 Flâneur。漫步、观察、写字、拍片，也做一些顺手的小工具。',
  bio: [
    '欢迎来到我的精神自留地。这里没有整齐划一的商业名片感，我希望它更像一本随手翻开的私人档案：从最熟悉的晴朗桌面开始，经过赤红丝网印的工具台、暗房里的相片、流动的文字与胶片，最后安静停在深夜的信箱里。',
    'Flâneur 在法语里指的是在城市里漫无目的游走、却又清醒观察一切的漫游者。对我而言，做工具、拍照、写作和拍电影，都是游走后留下的不同切片。',
    '站点里的部分图片与日志仍为演示占位，后续会持续换成我自己拍摄的作品、文章和片场花絮。',
  ],
  focus: [
    { code: '01', title: 'Artifact · 工具', desc: '提高生产力、丰富生活、娱乐的个人小工具。', href: '/tools/' },
    { code: '02', title: 'Frame · 相片', desc: '暗房网格、光线切片与可拖拽的无限相片墙。', href: '/gallery/' },
    { code: '03', title: 'Writing · 写作', desc: '关于光影、阅读与日常思考的文章和配图。', href: '/writing/' },
    { code: '04', title: 'Cinema · 电影制作', desc: '短片拍摄的剧照、花絮、分镜、进度与日志。', href: '/cinema/' },
  ],
  now: [
    { key: 'Status', val: '持续更新中' },
    { key: 'Working On', val: '个人短片《潜行者日记》（暂定名）实拍与剪辑' },
    { key: 'Kit', val: '相机 / 笔记本 / 剪辑台 / Python' },
    { key: 'Contact', val: '欢迎在留言板或联系页打个招呼' },
  ],
};

export const TOOLS: ToolItem[] = [
  {
    id: 'tc-calc',
    code: '01',
    title: '时间码 / 帧率换算',
    enTitle: 'Timecode Converter',
    status: 'ONLINE',
    desc: '在 24 / 25 / 30 / 60 fps 之间实时互转总帧数、秒数与 HH:MM:SS:FF 时间码，剪辑与场记顺手可用。',
    actionTab: 'timecode',
  },
  {
    id: 'aspect-calc',
    code: '02',
    title: '电影画幅与裁切计算',
    enTitle: 'Aspect Ratio Calculator',
    status: 'ONLINE',
    desc: '快速换算 2.39:1 变形宽银幕、1.85:1 院线、16:9 与 4:3 在任意宽度下的分辨率与裁切比例。',
    actionTab: 'aspect',
  },
  {
    id: 'read-estimator',
    code: '03',
    title: '文稿字数与阅读估算',
    enTitle: 'Manuscript Meter',
    status: 'ONLINE',
    desc: '粘贴草稿或对白，即时统计中文字数、英文词数、段落数与预估朗读时长。',
    actionTab: 'reading',
  },
  {
    id: 'shot-checklist',
    code: '04',
    title: '片场本地脚本集',
    enTitle: 'Local Python Scripts',
    status: 'LOCAL',
    desc: '本地使用的命令行小工具：代理素材批量转码、场记 CSV 导出与哈希校验。',
  },
];

export const ESSAYS: Essay[] = [
  {
    slug: 'from-daylight-to-darkroom',
    no: '01',
    date: '2026-12-18',
    category: '随笔',
    title: '从阳光桌面走到暗房：关于这个网站的一点想法',
    enTitle: 'From Daylight to Darkroom',
    readTime: '4 min',
    excerpt: '不想用文字告诉别人“你正在进入哪一层”。光线的明暗和色彩的冷暖，本来就比标签更有说服力。',
    cover: '/images/writing/essay-01.png',
    coverCaption: 'FIG.01 — 光线与波形视觉草稿（演示图）',
    paragraphs: [
      '大多数个人网站一打开就想把所有东西摊在桌面上：头像、简介、项目卡片、社交媒体图标。它高效，像一张标准化的名片，但我总觉得少了点推门进去之后光线慢慢暗下来的过程。',
      '所以我试着反过来做：第一眼是再熟悉不过的晴朗草坪和蓝天桌面，轻松、明亮、没有距离感；往下滚动，画面褪成丝网印的工具台，再进入暗房里的相片、电蓝色的文字与液态银波，最后沉进电影胶片和极黑的信箱。',
      '不需要写“你现在在第几层”。就像真正走进一间放映室时，眼睛会自己适应光线。',
      '本文为演示示例，后续会替换为 Bruce jinji 尽己 的真实文章与配图。',
    ],
  },
  {
    slug: 'notes-on-night-light',
    no: '02',
    date: '2026-12-09',
    category: '图文笔记',
    title: '夜间勘景：关于蓝色路灯与玻璃反光的三张草稿',
    enTitle: 'Night Scouting Notes',
    readTime: '3 min',
    excerpt: '拍夜景最怕的不是黑，而是所有光源都失去了方向。记录一次在楼梯间和雨夜窗口里测试反光的笔记。',
    cover: '/images/writing/essay-02.png',
    coverCaption: 'FIG.02 — 窗口斜向反射光比测试（演示图）',
    paragraphs: [
      '昨晚带着一支小灯和一台便携相机去看了三处备用外景。真正的惊喜往往不在预设的机位上，而在走廊拐角那块反光的磨砂玻璃上——楼下的蓝色冷光和远处一点点暖白车灯在玻璃上叠成了很克制的层次。',
      '拍片子时我越来越偏爱留出“看不清的地方”。当画面全被照亮，观众的视线会滑过去；只有暗部足够稳，哪怕是一条细微的轮廓光，也能让人停下来多看两秒。',
      '这张图目前是测试视觉，等你放进真实的勘景照片后，悬停预览和正文插图会同步更新。',
    ],
  },
  {
    slug: 'writing-as-editing',
    no: '03',
    date: '2026-11-26',
    category: '随笔',
    title: '写作很像剪辑：留下来的是切口，不是全部素材',
    enTitle: 'Writing as Editing',
    readTime: '5 min',
    excerpt: '很多时候卡住不是因为没东西可写，而是舍不得删掉那些“还不错但并不属于这一段”的句子。',
    cover: '/images/writing/essay-03.png',
    coverCaption: 'FIG.03 — 桌面聚光与文字留白（演示图）',
    paragraphs: [
      '剪辑台上最常见的动作不是拼接，而是把一个拍得很辛苦的镜头拖出时间线。写作也是一样：初稿往往是在堆积感受，真正让它站起来的，是后来冷着心删掉的那一半。',
      '我希望“写作”能保持一种安静的纸感——索引是流动的液态银波与 ASCII 孔洞，而点开长文后回到干净温暖的稿纸上，安静读完每一行。',
      '不同的页面有不同的温度和节奏，本身就是一种美感。',
    ],
  },
];

export const CINEMA_PROJECT = {
  code: 'PROJECT 01 / SHORT FILM',
  title: '《潜行者日记》（暂定名）',
  enTitle: 'Untitled Night Study',
  logline: '一部关于失眠、旧录像带与城市边缘光影的独立短片。这里记录拍摄周期中的素材、剧照、花絮、进度与导演日志。',
  overallProgress: 58,
  updatedAt: '2026-12-22',
  specs: '2.39:1 / 24FPS / 18 MIN TARGET',
};

export const CINEMA_STAGES: CinemaStage[] = [
  { label: '剧本与大纲', enLabel: 'Script', percent: 100, state: 'DONE', note: '定稿 V3，共 14 场' },
  { label: '分镜与勘景', enLabel: 'Pre-Prod', percent: 100, state: 'DONE', note: '完成核心机位图与灯光参考' },
  { label: '实拍执行', enLabel: 'Shooting', percent: 76, state: 'ACTIVE', note: '已完成 10 / 14 场，剩余夜戏补拍' },
  { label: '粗剪与精剪', enLabel: 'Editing', percent: 35, state: 'ACTIVE', note: '前 6 分钟节奏版已出' },
  { label: '调色与声音', enLabel: 'DI / Sound', percent: 10, state: 'NEXT', note: '正在采集环境底噪样本' },
];

export const CINEMA_FRAMES: CinemaFrame[] = [
  {
    id: 'f1',
    code: 'SC.01 / TK.04',
    title: '地下通道背影测试',
    category: 'STILLS',
    categoryLabel: '剧照',
    date: '2026-12-19',
    camera: '35mm / T2.0 / 1/48s',
    image: '/images/cinema/frame-01.png',
    note: '使用头顶冷蓝荧光与远处对称透视压出孤独感，人物剪影不做补光。',
  },
  {
    id: 'f2',
    code: 'SC.02 / TK.02',
    title: '楼梯间硬光斜切',
    category: 'STILLS',
    categoryLabel: '剧照',
    date: '2026-12-15',
    camera: '50mm / T2.8 / ISO 1600',
    image: '/images/cinema/frame-02.png',
    note: '模拟夜半推门而入的狭长光束，保留台阶几何节奏。',
  },
  {
    id: 'f3',
    code: 'BTS.01 / DAY.06',
    title: '顶灯柔光箱架设现场',
    category: 'BTS',
    categoryLabel: '花絮',
    date: '2026-12-11',
    camera: '28mm / BTS Still',
    image: '/images/cinema/frame-03.png',
    note: '小空间顶光很难藏灯脚，最后用了斜拉支架把光线压到正中桌面上。',
  },
  {
    id: 'f4',
    code: 'SB.04 / PANEL.02',
    title: '镜面走廊透视分镜稿',
    category: 'STORYBOARD',
    categoryLabel: '分镜',
    date: '2026-11-29',
    camera: 'Paper / 2.39:1',
    image: '/images/cinema/frame-04.png',
    note: '计划用一组缓慢推进的中心对称镜头完成从日常到梦境的转场。',
  },
  {
    id: 'f5',
    code: 'LT.02 / TEST',
    title: '冷青主光与暖白轮廓测试',
    category: 'LIGHTING',
    categoryLabel: '灯光测试',
    date: '2026-11-22',
    camera: '50mm / T2.0 / WB 4800K',
    image: '/images/cinema/frame-05.png',
    note: '对比 1:6 的光比，确认暗部蓝阶不会断层，高光边缘保留一点柔和溢出。',
  },
  {
    id: 'f6',
    code: 'SC.06 / TK.01',
    title: '凌晨天台天际线',
    category: 'STILLS',
    categoryLabel: '剧照',
    date: '2026-12-20',
    camera: '85mm / T4.0 / Dawn',
    image: '/images/cinema/frame-06.png',
    note: '蓝调时刻仅有不到 20 分钟可用窗口，第一条直接保下。',
  },
];

export const CINEMA_LOGS: CinemaLog[] = [
  {
    day: 'DAY 18',
    date: '2026-12-20',
    title: '赶上蓝调时刻的最后十二分钟',
    phase: '实拍',
    location: '老小区天台',
    summary: '凌晨五点二十上去架机器，风很大但空气极透，天际线刚好从死黑浮出一点青蓝。',
    body: [
      '原本担心天气预报里的多云会让结尾空镜显得太闷，结果云层被远处的城市光打亮，反而多出了一层细腻的过渡。',
      '这一镜拍完后，整部片子的外景基本收齐，接下来重点是把第 11 到 14 场室内夜戏和补录的环境声收尾。',
    ],
    image: '/images/cinema/frame-06.png',
  },
  {
    day: 'DAY 12',
    date: '2026-12-15',
    title: '在狭窄楼梯间里做减法',
    phase: '实拍',
    location: '旧厂房西梯',
    summary: '关掉所有常亮灯，只留一盏斜向硬光，画面一下就沉下来了。',
    body: [
      '最开始试了三盏灯想把墙面纹理全打出来，回看监视器觉得太“干净”，不像夜里一个人上楼的感觉。',
      '后来干脆关掉两盏，只让一束光擦过扶手和台阶边缘，节奏瞬间对了。',
    ],
    image: '/images/cinema/frame-02.png',
  },
  {
    day: 'DAY 06',
    date: '2026-12-11',
    title: '顶灯架设与花絮记录',
    phase: '花絮 / 测试',
    location: '室内置景',
    summary: '顶光的阴影方向比正面光更有压迫感，调高度花了快一个小时。',
    body: [
      '小团队拍片最有意思的就是一边解决问题一边留花絮。这张工作照虽然构图随意，但回头看特别能记起当时折腾灯光的那股劲儿。',
    ],
    image: '/images/cinema/frame-03.png',
  },
  {
    day: 'DAY 01',
    date: '2026-11-29',
    title: '画完第一批核心分镜',
    phase: '筹备',
    location: '书桌',
    summary: '定下了全片统一的中轴构图和 2.39:1 宽银幕比例。',
    body: [
      '从一开始就不打算拍太多晃动的手持镜头，我想让画面像一台静静凝视的旧显示器，把观众慢慢拉进去。',
    ],
    image: '/images/cinema/frame-04.png',
  },
];

// Frame / 相片 — film.4wide.jp inspired editorial photography archive
export const PICKUP_PHOTOS: FramePhoto[] = [
  {
    id: 'pk-1',
    no: 'P1',
    title: 'Quiet Corridor',
    src: '/images/gallery/pickup-01.png',
    width: 1280,
    height: 720,
    camera: 'Sigma fp (Ver.1.00)',
    lens: '50mm F2 DG | Contemporary',
    focalLength: '50mm',
    aperture: 'F2.8',
    shutter: '1/125s',
    iso: '400',
    whiteBalance: 'Daylight',
    date: '2026-12-18 16:42',
    location: 'North Wing',
    note: '黑白走廊里的对称窗光，没有任何额外人工照明。',
  },
  {
    id: 'pk-2',
    no: 'P2',
    title: 'Blue Hour Shore',
    src: '/images/gallery/pickup-02.png',
    width: 1280,
    height: 720,
    camera: 'Sigma fp (Ver.1.00)',
    lens: '45mm F2.8 DG | Contemporary',
    focalLength: '45mm',
    aperture: 'F4.0',
    shutter: '1/60s',
    iso: '800',
    whiteBalance: 'Auto',
    date: '2026-12-09 17:18',
    location: 'Coastline',
    note: '日落后的二十分钟，海面把天空压缩成几条细小的银纹。',
  },
  {
    id: 'pk-3',
    no: 'P3',
    title: 'Amber Table',
    src: '/images/gallery/pickup-03.png',
    width: 1280,
    height: 720,
    camera: 'Sigma fp (Ver.1.00)',
    lens: '50mm F2 DG | Contemporary',
    focalLength: '50mm',
    aperture: 'F2.0',
    shutter: '1/80s',
    iso: '1600',
    whiteBalance: '3800K',
    date: '2026-11-28 20:06',
    location: 'Cafe Corner',
    note: '窗内暖黄光与玻璃外蓝调暮色形成安静的对峙。',
  },
];

export const FAVORITE_PHOTOS = [
  { src: '/images/gallery/favorite-01.png', alt: '黄昏站台人群剪影', caption: 'Favorite / 01 — Platform Mist' },
  { src: '/images/gallery/favorite-02.png', alt: '暮色走廊中的一束低光', caption: 'Favorite / 02 — Last Light' },
];

export const FRAME_PHOTOS: FramePhoto[] = [
  { id: 'f01', no: '01', title: 'Concrete Facade', src: '/images/gallery/photo-01.png', width: 600, height: 900, camera: 'Sigma fp', lens: '50mm F2 DG', focalLength: '50mm', aperture: 'F2.5', shutter: '1/640s', iso: '200', whiteBalance: 'Auto', date: '2026-11-21 12:18', location: 'Street East', note: '灰白色水泥墙与低饱和度门面。' },
  { id: 'f02', no: '02', title: 'Morning Cup', src: '/images/gallery/photo-02.png', width: 900, height: 600, camera: 'Sigma fp', lens: '45mm F2.8 DG', focalLength: '45mm', aperture: 'F2.8', shutter: '1/250s', iso: '400', whiteBalance: 'Daylight', date: '2026-11-19 09:42', location: 'Window Ledge', note: '上午九点半的斜光刚好擦过杯沿。' },
  { id: 'f03', no: '03', title: 'River Bridge', src: '/images/gallery/photo-03.png', width: 900, height: 600, camera: 'Sigma fp', lens: '50mm F2 DG', focalLength: '50mm', aperture: 'F5.6', shutter: '1/160s', iso: '400', whiteBalance: 'Cloudy', date: '2026-11-15 16:55', location: 'Old Wharf', note: '阴天河面上的一道青灰色桥影。' },
  { id: 'f04', no: '04', title: 'Leaf Shadow', src: '/images/gallery/photo-04.png', width: 840, height: 720, camera: 'Ricoh GR III', lens: '28mm F2.8', focalLength: '28mm', aperture: 'F4.0', shutter: '1/500s', iso: '100', whiteBalance: 'Auto', date: '2026-11-12 14:20', location: 'Alley Wall', note: '白墙上被风吹散的树叶阴影。' },
  { id: 'f05', no: '05', title: 'Room Frame', src: '/images/gallery/photo-05.png', width: 900, height: 600, camera: 'Sigma fp', lens: '50mm F2 DG', focalLength: '50mm', aperture: 'F2.0', shutter: '1/100s', iso: '800', whiteBalance: '3400K', date: '2026-11-08 19:33', location: 'Studio', note: '一盏低瓦数射灯打在墙面小框上。' },
  { id: 'f06', no: '06', title: 'Stairwell Shaft', src: '/images/gallery/photo-06.png', width: 600, height: 900, camera: 'Sigma fp', lens: '50mm F2 DG', focalLength: '50mm', aperture: 'F2.8', shutter: '1/200s', iso: '1600', whiteBalance: 'Mono', date: '2026-11-04 17:10', location: 'West Stair', note: '黑白模式下的楼梯切面光。' },
  { id: 'f07', no: '07', title: 'Fog Horizon', src: '/images/gallery/photo-07.png', width: 900, height: 600, camera: 'Ricoh GR III', lens: '28mm F2.8', focalLength: '28mm', aperture: 'F5.6', shutter: '1/320s', iso: '200', whiteBalance: 'Auto', date: '2026-10-29 06:15', location: 'Harbor', note: '清晨大雾里海与天的边界几乎消失。' },
  { id: 'f08', no: '08', title: 'Rain Glow', src: '/images/gallery/photo-08.png', width: 800, height: 600, camera: 'Sigma fp', lens: '45mm F2.8 DG', focalLength: '45mm', aperture: 'F2.8', shutter: '1/50s', iso: '3200', whiteBalance: 'Auto', date: '2026-10-22 22:08', location: 'Overpass', note: '雨后高架桥下的冷暖散景。' },
  { id: 'f09', no: '09', title: 'Sky Slit', src: '/images/gallery/photo-09.png', width: 600, height: 900, camera: 'Sigma fp', lens: '50mm F2 DG', focalLength: '50mm', aperture: 'F4.0', shutter: '1/400s', iso: '100', whiteBalance: 'Auto', date: '2026-10-18 11:02', location: 'District B', note: '两栋楼之间挤出的一道天空。' },
  { id: 'f10', no: '10', title: 'Projector Beam', src: '/images/gallery/photo-10.png', width: 900, height: 600, camera: 'Sigma fp', lens: '50mm F2 DG', focalLength: '50mm', aperture: 'F2.0', shutter: '1/60s', iso: '1600', whiteBalance: 'Tungsten', date: '2026-10-11 21:44', location: 'Screening', note: '放映机光束里缓慢浮动的灰尘。' },
  { id: 'f11', no: '11', title: 'Aperture Eclipse', src: '/images/gallery/photo-11.png', width: 840, height: 720, camera: 'Sigma fp', lens: '50mm F2 DG', focalLength: '50mm', aperture: 'F2.0', shutter: '1/125s', iso: '800', whiteBalance: 'Mono', date: '2026-10-03 23:12', location: 'Darkroom', note: '两道环形光的错位重叠。' },
  { id: 'f12', no: '12', title: 'Train Blur', src: '/images/gallery/photo-12.png', width: 900, height: 600, camera: 'Ricoh GR III', lens: '28mm F2.8', focalLength: '28mm', aperture: 'F4.0', shutter: '1/15s', iso: '1600', whiteBalance: 'Auto', date: '2026-09-25 19:50', location: 'Line 2', note: '晚高峰电车窗外被拉长的灯带。' },
];

export const GALLERY_WORKS = FRAME_PHOTOS.slice(0, 6).map((p) => ({
  id: p.id,
  no: p.no,
  title: p.title,
  thumbnail: p.src,
}));
