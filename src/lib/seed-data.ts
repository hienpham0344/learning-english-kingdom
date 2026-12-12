import type { MonsterSpriteId, QuestionType } from '@/types/kingdom';

export interface SeedQuestion {
  questionType: QuestionType;
  prompt: string;
  ttsText: string;
  options?: string[] | null;
  correctAnswer: string;
  explanationVi: string;
  points: number;
}

export interface SeedStage {
  id: string;
  slug: string;
  title: string;
  monsterName: string;
  monsterSprite: MonsterSpriteId;
  description: string;
  isRoyalArena: boolean;
  isPublished: boolean;
  sortOrder: number;
  questions: SeedQuestion[];
}

export const DEFAULT_SEED_NPC_NAME = 'Cô Giáo Dẫn Đường';
export const DEFAULT_SEED_NPC_GREETING =
  'Chào mừng các hiệp sĩ lớp 6 đến với Tiểu Vương Quốc Phước Tân! Hãy đánh bại quái vật từ vựng & ngữ pháp để bước lên ngai vàng Quốc Vương nhé!';

export const SEED_STAGES: SeedStage[] = [
  {
    id: 'unit-1-my-new-school',
    slug: 'unit-1-my-new-school',
    title: 'Unit 1: My New School',
    monsterName: 'Quái Vật Phấn Trắng',
    monsterSprite: 'chalk-golem',
    description:
      'Đồ dùng học tập, môn học và cụm động từ play / do / have / study trong SGK Tiếng Anh 6 Global Success.',
    isRoyalArena: false,
    isPublished: true,
    sortOrder: 1,
    questions: [
      {
        questionType: 'multiple_choice',
        prompt: 'Duy and Phong often ___ judo after school on Fridays.',
        ttsText: 'Duy and Phong often do judo after school on Fridays.',
        options: ['do', 'play', 'have', 'study'],
        correctAnswer: 'do',
        explanationVi:
          'Ta dùng "do" với các môn võ thuật và bài tập cá nhân: "do judo", "do karate", "do homework".',
        points: 100,
      },
      {
        questionType: 'multiple_choice',
        prompt: 'Students live and study at a ___ school from Monday to Friday.',
        ttsText: 'Students live and study at a boarding school from Monday to Friday.',
        options: ['boarding', 'pocket', 'creative', 'compass'],
        correctAnswer: 'boarding',
        explanationVi:
          '"Boarding school" là trường nội trú — nơi học sinh ở lại trường trong tuần và về nhà dịp cuối tuần.',
        points: 100,
      },
      {
        questionType: 'multiple_choice',
        prompt: 'We ___ English and Maths lessons on Monday morning.',
        ttsText: 'We have English and Maths lessons on Monday morning.',
        options: ['have', 'play', 'do', 'ride'],
        correctAnswer: 'have',
        explanationVi:
          'Cụm cố định trong Unit 1: "have lessons" (có tiết học), còn "study" đi trực tiếp với tên môn học như "study Maths".',
        points: 100,
      },
      {
        questionType: 'multiple_choice',
        prompt: 'You use a pencil ___ when your pencil tip is broken.',
        ttsText: 'You use a pencil sharpener when your pencil tip is broken.',
        options: ['sharpener', 'rubber', 'textbook', 'uniform'],
        correctAnswer: 'sharpener',
        explanationVi:
          '"Pencil sharpener" là cái gọt bút chì; "rubber" là cục tẩy, "textbook" là sách giáo khoa.',
        points: 100,
      },
      {
        questionType: 'fill_blank',
        prompt:
          'Ghép chữ cái: We use a ___ in Maths lessons to work with big numbers. (máy tính bỏ túi)',
        ttsText: 'We use a calculator in Maths lessons to work with big numbers.',
        correctAnswer: 'calculator',
        explanationVi:
          '"Calculator" là máy tính bỏ túi — đồ dùng học tập rất quen thuộc trong môn Toán (Maths).',
        points: 100,
      },
      {
        questionType: 'fill_blank',
        prompt:
          'Ghép chữ cái: Please bring your ___ to draw nice circles in Geometry! (chiếc com-pa)',
        ttsText: 'Please bring your compass to draw nice circles in Geometry!',
        correctAnswer: 'compass',
        explanationVi:
          '"Compass" trong Unit 1 có nghĩa là chiếc com-pa dùng để vẽ hình tròn (ngoài ra còn có nghĩa là la bàn).',
        points: 100,
      },
      {
        questionType: 'fill_blank',
        prompt:
          'Ghép chữ cái: At Phuoc Tan Secondary School, students look very smart in their school ___. (đồng phục)',
        ttsText: 'At Phuoc Tan Secondary School, students look very smart in their school uniform.',
        correctAnswer: 'uniform',
        explanationVi:
          '"School uniform" là đồng phục học sinh (ví dụ: áo trắng và quần/váy xanh).',
        points: 100,
      },
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp thành câu hoàn chỉnh: "Họ chơi bóng đá ở sân trường."',
        ttsText: 'They play football in the playground.',
        correctAnswer: 'They play football in the playground',
        explanationVi:
          'Ta dùng "play" với các môn thể thao có bóng ("play football") và trạng ngữ chỉ nơi chốn "in the playground" đặt cuối câu.',
        points: 100,
      },
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp thành câu hoàn chỉnh: "Trường mới của mình có một thư viện lớn."',
        ttsText: 'My new school has a big library.',
        correctAnswer: 'My new school has a big library',
        explanationVi:
          'Chủ ngữ số ít "My new school" đi với động từ "has" và cụm danh từ "a big library" (tính từ "big" đứng trước danh từ "library").',
        points: 100,
      },
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp thành câu hoàn chỉnh: "Lan học môn Khoa học với bạn cùng lớp."',
        ttsText: 'Lan studies science with her classmates.',
        correctAnswer: 'Lan studies science with her classmates',
        explanationVi:
          'Chủ ngữ ngôi thứ ba số ít "Lan" đi với "studies" (đổi y -> ies): "Lan studies science with her classmates".',
        points: 100,
      },
    ],
  },
  {
    id: 'unit-2-my-house',
    slug: 'unit-2-my-house',
    title: 'Unit 2: My House',
    monsterName: 'Yêu Tinh Lâu Đài Cổ',
    monsterSprite: 'castle-goblin',
    description:
      'Các phòng, đồ nội thất, sở hữu cách (\'s) và giới từ chỉ nơi chốn trong ngôi nhà.',
    isRoyalArena: false,
    isPublished: true,
    sortOrder: 2,
    questions: [
      {
        questionType: 'multiple_choice',
        prompt: 'The coffee table is ___ the sofa and the television.',
        ttsText: 'The coffee table is between the sofa and the television.',
        options: ['between', 'under', 'in', 'on'],
        correctAnswer: 'between',
        explanationVi:
          'Khi có công thức "... A and B" (giữa hai vật A và B), ta luôn dùng giới từ "between".',
        points: 100,
      },
      {
        questionType: 'multiple_choice',
        prompt: 'This is ___ bedroom. It has a blue desk near the window.',
        ttsText: "This is Nam's bedroom. It has a blue desk near the window.",
        options: ["Nam's", 'Nams', 'of Nam', 'Nam is'],
        correctAnswer: "Nam's",
        explanationVi:
          'Sở hữu cách với tên riêng số ít thêm "\'s" ngay sau tên: "Nam\'s bedroom" (phòng ngủ của Nam).',
        points: 100,
      },
      {
        questionType: 'multiple_choice',
        prompt: 'There is a big green tree ___ front of my grandparents\' country house.',
        ttsText: "There is a big green tree in front of my grandparents' country house.",
        options: ['in', 'on', 'at', 'next'],
        correctAnswer: 'in',
        explanationVi:
          'Cụm giới từ chỉ vị trí cố định là "in front of" (ở phía trước).',
        points: 100,
      },
      {
        questionType: 'multiple_choice',
        prompt: 'My socks and T-shirts are inside the chest of ___.',
        ttsText: 'My socks and T-shirts are inside the chest of drawers.',
        options: ['drawers', 'sinks', 'cookers', 'lamps'],
        correctAnswer: 'drawers',
        explanationVi:
          '"Chest of drawers" là tủ có nhiều ngăn kéo đựng quần áo trong phòng ngủ.',
        points: 100,
      },
      {
        questionType: 'fill_blank',
        prompt:
          'Ghép chữ cái: Hang your school coat inside the ___ in your bedroom. (tủ quần áo lớn)',
        ttsText: 'Hang your school coat inside the wardrobe in your bedroom.',
        correctAnswer: 'wardrobe',
        explanationVi:
          '"Wardrobe" là tủ quần áo đứng (thường để treo áo khoác, đồng phục).',
        points: 100,
      },
      {
        questionType: 'fill_blank',
        prompt:
          'Ghép chữ cái: Put the dirty plates into the ___ after dinner, please. (máy rửa bát)',
        ttsText: 'Put the dirty plates into the dishwasher after dinner, please.',
        correctAnswer: 'dishwasher',
        explanationVi:
          '"Dishwasher" (dish + washer) là máy rửa bát đặt trong phòng bếp.',
        points: 100,
      },
      {
        questionType: 'fill_blank',
        prompt:
          'Ghép chữ cái: My mother is cooking delicious soup in the ___. (phòng bếp)',
        ttsText: 'My mother is cooking delicious soup in the kitchen.',
        correctAnswer: 'kitchen',
        explanationVi:
          '"Kitchen" là phòng bếp — nơi nấu ăn của gia đình.',
        points: 100,
      },
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp thành câu hoàn chỉnh: "Con mèo đang nằm dưới cái bàn."',
        ttsText: 'The cat is under the table.',
        correctAnswer: 'The cat is under the table',
        explanationVi:
          'Cấu trúc miêu tả vị trí: Chủ ngữ "The cat" + "is" + giới từ "under" + "the table".',
        points: 100,
      },
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp thành câu hoàn chỉnh: "Có một chiếc đèn bàn cạnh giường ngủ."',
        ttsText: 'There is a lamp next to the bed.',
        correctAnswer: 'There is a lamp next to the bed',
        explanationVi:
          '"There is + a/an + danh từ số ít" dùng để giới thiệu sự tồn tại của vật; "next to" nghĩa là ở bên cạnh.',
        points: 100,
      },
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp thành câu hoàn chỉnh: "Gia đình mình sống trong một ngôi nhà ở quê."',
        ttsText: 'My family lives in a country house.',
        correctAnswer: 'My family lives in a country house',
        explanationVi:
          '"Country house" là ngôi nhà ở vùng quê; chủ ngữ số ít "My family" đi với động từ "lives".',
        points: 100,
      },
    ],
  },
  {
    id: 'unit-3-my-friends',
    slug: 'unit-3-my-friends',
    title: 'Unit 3: My Friends',
    monsterName: 'Slime Hoàng Gia Tinh Nghịch',
    monsterSprite: 'friendly-slime',
    description:
      'Tính từ miêu tả ngoại hình, tính cách bạn bè và cách dùng be vs have/has.',
    isRoyalArena: false,
    isPublished: true,
    sortOrder: 3,
    questions: [
      {
        questionType: 'multiple_choice',
        prompt: 'Minh always finishes all his exercises before class. He is very ___.',
        ttsText: 'Minh always finishes all his exercises before class. He is very hard-working.',
        options: ['hard-working', 'shy', 'talkative', 'boring'],
        correctAnswer: 'hard-working',
        explanationVi:
          '"Hard-working" là chăm chỉ, siêng năng — hoàn toàn khớp với việc luôn hoàn thành bài tập trước giờ học.',
        points: 100,
      },
      {
        questionType: 'multiple_choice',
        prompt: 'My best friend Mai ___ long black hair and a bright smile.',
        ttsText: 'My best friend Mai has long black hair and a bright smile.',
        options: ['has', 'is', 'have', 'are'],
        correctAnswer: 'has',
        explanationVi:
          'Khi miêu tả mái tóc, đôi mắt (danh từ), ta dùng "have/has": Mai là ngôi thứ 3 số ít nên dùng "has". Dùng "is" cho tính từ (tall, slim).',
        points: 100,
      },
      {
        questionType: 'multiple_choice',
        prompt: 'Phuc talks all the time in class! Everyone says he is ___.',
        ttsText: 'Phuc talks all the time in class! Everyone says he is talkative.',
        options: ['talkative', 'careful', 'quiet', 'patient'],
        correctAnswer: 'talkative',
        explanationVi:
          '"Talkative" (từ động từ "talk") có nghĩa là hay nói, nói nhiều.',
        points: 100,
      },
      {
        questionType: 'multiple_choice',
        prompt: 'Little Hoa feels ___ when she meets new people for the first time.',
        ttsText: 'Little Hoa feels shy when she meets new people for the first time.',
        options: ['shy', 'funny', 'clever', 'sporty'],
        correctAnswer: 'shy',
        explanationVi:
          '"Shy" là nhút nhát, rụt rè khi gặp người lạ.',
        points: 100,
      },
      {
        questionType: 'fill_blank',
        prompt:
          'Ghép chữ cái: Elena can speak in front of the whole school easily. She is very ___. (tự tin)',
        ttsText: 'Elena can speak in front of the whole school easily. She is very confident.',
        correctAnswer: 'confident',
        explanationVi:
          '"Confident" là tự tin — dám đứng phát biểu trước toàn trường.',
        points: 100,
      },
      {
        questionType: 'fill_blank',
        prompt:
          'Ghép chữ cái: Phong loves drawing comics and writing new stories. He is ___. (sáng tạo)',
        ttsText: 'Phong loves drawing comics and writing new stories. He is creative.',
        correctAnswer: 'creative',
        explanationVi:
          '"Creative" là giàu tính sáng tạo, thích vẽ tranh và sáng tác câu chuyện mới.',
        points: 100,
      },
      {
        questionType: 'fill_blank',
        prompt:
          'Ghép chữ cái: Linh always helps sick friends and shares her lunch. She is very ___. (chu đáo, biết quan tâm)',
        ttsText: 'Linh always helps sick friends and shares her lunch. She is very caring.',
        correctAnswer: 'caring',
        explanationVi:
          '"Caring" (từ động từ "care") là biết quan tâm, chu đáo với bạn bè xung quanh.',
        points: 100,
      },
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp thành câu hoàn chỉnh: "Cô ấy có mái tóc xoăn màu nâu."',
        ttsText: 'She has brown curly hair.',
        correctAnswer: 'She has brown curly hair',
        explanationVi:
          'Cấu trúc miêu tả tóc: Chủ ngữ "She" + "has" + tính từ chỉ màu sắc/hình dáng + "hair".',
        points: 100,
      },
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp thành câu hoàn chỉnh: "Bạn thân của mình rất tốt bụng và hài hước."',
        ttsText: 'My best friend is kind and funny.',
        correctAnswer: 'My best friend is kind and funny',
        explanationVi:
          'Với các tính từ chỉ tính cách ("kind", "funny"), ta dùng động từ to be "is" sau chủ ngữ số ít "My best friend".',
        points: 100,
      },
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp thành câu hoàn chỉnh: "Các bạn học sinh trường Phước Tân rất thân thiện."',
        ttsText: 'The students are very friendly.',
        correctAnswer: 'The students are very friendly',
        explanationVi:
          'Chủ ngữ số nhiều "The students" đi với động từ to be "are" + "very friendly" (rất thân thiện).',
        points: 100,
      },
    ],
  },
  {
    id: 'boss-present-simple',
    slug: 'boss-present-simple',
    title: 'Hang Rồng: Thì Hiện Tại Đơn',
    monsterName: 'Quái Vật Thì Hiện Tại Đơn',
    monsterSprite: 'present-simple-dragon',
    description:
      'Chinh phục quy tắc am/is/are, V(s/es), don\'t/doesn\'t, Do/Does và trạng từ tần suất!',
    isRoyalArena: false,
    isPublished: true,
    sortOrder: 4,
    questions: [
      {
        questionType: 'multiple_choice',
        prompt: 'My brother ___ cartoons on TV after dinner every evening.',
        ttsText: 'My brother watches cartoons on TV after dinner every evening.',
        options: ['watches', 'watch', 'watching', 'is watch'],
        correctAnswer: 'watches',
        explanationVi:
          'Dấu hiệu "every evening" dùng Thì Hiện Tại Đơn. Chủ ngữ số ít "My brother" + động từ tận cùng bằng "-ch" thêm "-es" -> "watches".',
        points: 100,
      },
      {
        questionType: 'multiple_choice',
        prompt: 'Lan and Hoa ___ go to school on Sundays.',
        ttsText: "Lan and Hoa don't go to school on Sundays.",
        options: ["don't", "doesn't", "aren't", "isn't"],
        correctAnswer: "don't",
        explanationVi:
          'Chủ ngữ số nhiều "Lan and Hoa" (= They) với động từ thường "go" ở câu phủ định dùng trợ động từ "don\'t" + V nguyên mẫu.',
        points: 100,
      },
      {
        questionType: 'multiple_choice',
        prompt: '___ your father drink coffee every morning?',
        ttsText: 'Does your father drink coffee every morning?',
        options: ['Does', 'Do', 'Is', 'Are'],
        correctAnswer: 'Does',
        explanationVi:
          'Câu hỏi Yes/No thì hiện tại đơn với chủ ngữ số ít "your father" (= he) và động từ thường "drink": đảo "Does" lên đầu câu.',
        points: 100,
      },
      {
        questionType: 'multiple_choice',
        prompt: 'Choose the sentence with the CORRECT position of "usually":',
        ttsText: 'She is usually early for school.',
        options: [
          'She is usually early for school.',
          'She usually is early for school.',
          'Usually she is for school early.',
          'She is early usually for school.',
        ],
        correctAnswer: 'She is usually early for school.',
        explanationVi:
          'Quy tắc vàng của trạng từ tần suất (always, usually, often, never): Đứng SAU động từ to be ("is usually") và đứng TRƯỚC động từ thường!',
        points: 100,
      },
      {
        questionType: 'fill_blank',
        prompt:
          'Ghép chữ cái: Nam ___ English very hard every night. (chia động từ "study" ở hiện tại đơn)',
        ttsText: 'Nam studies English very hard every night.',
        correctAnswer: 'studies',
        explanationVi:
          'Với chủ ngữ số ít "Nam", động từ "study" kết thúc bằng phụ âm + "y" nên đổi "y" thành "i" rồi thêm "-es" -> "studies".',
        points: 100,
      },
      {
        questionType: 'fill_blank',
        prompt:
          'Ghép chữ cái: The sun ___ rises in the east. (100% — luôn luôn)',
        ttsText: 'The sun always rises in the east.',
        correctAnswer: 'always',
        explanationVi:
          '"Always" (luôn luôn — 100%) diễn tả sự thật hiển nhiên: Mặt trời luôn mọc ở hướng Đông.',
        points: 100,
      },
      {
        questionType: 'fill_blank',
        prompt:
          'Ghép chữ cái: My mother ___ to work by motorbike every day. (chia động từ "go" ở hiện tại đơn)',
        ttsText: 'My mother goes to work by motorbike every day.',
        correctAnswer: 'goes',
        explanationVi:
          'Chủ ngữ số ít "My mother" + động từ "go" kết thúc bằng "-o" nên phải thêm "-es" -> "goes".',
        points: 100,
      },
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp thành câu khẳng định đúng ở Thì Hiện Tại Đơn:',
        ttsText: 'He often rides his bike to school.',
        correctAnswer: 'He often rides his bike to school',
        explanationVi:
          'Trạng từ tần suất "often" đứng TRƯỚC động từ thường "rides": "He often rides his bike to school".',
        points: 100,
      },
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp thành câu phủ định đúng ở Thì Hiện Tại Đơn:',
        ttsText: 'She does not eat fast food.',
        correctAnswer: 'She does not eat fast food',
        explanationVi:
          'Sau trợ động từ "does not" (doesn\'t), động từ chính "eat" luôn trở về dạng nguyên mẫu không có "s".',
        points: 100,
      },
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp thành câu hỏi đúng ở Thì Hiện Tại Đơn (?):',
        ttsText: 'Do they play badminton every afternoon?',
        correctAnswer: 'Do they play badminton every afternoon',
        explanationVi:
          'Câu hỏi với "they": "Do + they + V nguyên mẫu (play) + tân ngữ + thời gian (every afternoon)?".',
        points: 100,
      },
    ],
  },
  {
    id: 'boss-present-continuous',
    slug: 'boss-present-continuous',
    title: 'Tháp Sét: Thì Hiện Tại Tiếp Diễn',
    monsterName: 'Phù Thủy Hiện Tại Tiếp Diễn',
    monsterSprite: 'present-continuous-wizard',
    description:
      'Làm chủ công thức am / is / are + V-ing cùng các dấu hiệu now, right now, at the moment, Look!, Listen!!',
    isRoyalArena: false,
    isPublished: true,
    sortOrder: 5,
    questions: [
      {
        questionType: 'multiple_choice',
        prompt: 'Listen! Someone ___ the piano in the music room.',
        ttsText: 'Listen! Someone is playing the piano in the music room.',
        options: ['is playing', 'plays', 'are playing', 'play'],
        correctAnswer: 'is playing',
        explanationVi:
          'Có dấu hiệu "Listen!" (Hãy lắng nghe kìa!) -> hành động đang diễn ra ngay lúc nói. Đại từ "Someone" luôn chia số ít -> "is playing".',
        points: 100,
      },
      {
        questionType: 'multiple_choice',
        prompt: 'Look! The boys ___ football in the schoolyard right now.',
        ttsText: 'Look! The boys are playing football in the schoolyard right now.',
        options: ['are playing', 'is playing', 'play', 'plays'],
        correctAnswer: 'are playing',
        explanationVi:
          'Có "Look!" và "right now" -> Thì Hiện Tại Tiếp Diễn; chủ ngữ số nhiều "The boys" đi với "are playing".',
        points: 100,
      },
      {
        questionType: 'multiple_choice',
        prompt: '___ you doing your English project at the moment?',
        ttsText: 'Are you doing your English project at the moment?',
        options: ['Are', 'Do', 'Is', 'Am'],
        correctAnswer: 'Are',
        explanationVi:
          'Phía sau chủ ngữ "you" là V-ing ("doing") và dấu hiệu "at the moment" nên ta đảo to be "Are" lên đầu câu hỏi!',
        points: 100,
      },
      {
        questionType: 'multiple_choice',
        prompt: 'Be quiet! The baby ___ in the bedroom now.',
        ttsText: 'Be quiet! The baby is sleeping in the bedroom now.',
        options: ['is sleeping', 'sleeps', 'are sleeping', 'sleeping'],
        correctAnswer: 'is sleeping',
        explanationVi:
          '"Be quiet!" (Trật tự nào!) và "now" báo hiệu em bé đang ngủ ngay lúc này -> dùng "is + V-ing" ("is sleeping"), không được quên "is"!',
        points: 100,
      },
      {
        questionType: 'fill_blank',
        prompt:
          'Ghép chữ cái: Minh is ___ in the pool at the moment. (dạng V-ing của "swim" — chú ý gấp đôi phụ âm!)',
        ttsText: 'Minh is swimming in the pool at the moment.',
        correctAnswer: 'swimming',
        explanationVi:
          'Động từ "swim" kết thúc bằng nguyên âm đơn + phụ âm đơn (i + m) nên gấp đôi chữ "m" trước khi thêm "-ing" -> "swimming"!',
        points: 100,
      },
      {
        questionType: 'fill_blank',
        prompt:
          'Ghép chữ cái: They are ___ their new bicycles in the park now. (dạng V-ing của "ride" — chú ý bỏ e!)',
        ttsText: 'They are riding their new bicycles in the park now.',
        correctAnswer: 'riding',
        explanationVi:
          'Động từ "ride" tận cùng bằng chữ "-e" câm nên ta bỏ "-e" rồi mới thêm "-ing" -> "riding"!',
        points: 100,
      },
      {
        questionType: 'fill_blank',
        prompt:
          'Ghép chữ cái: We are ___ English vocabulary for the royal battle right now. (dạng V-ing của "study")',
        ttsText: 'We are studying English vocabulary for the royal battle right now.',
        correctAnswer: 'studying',
        explanationVi:
          'Khi thêm "-ing" vào động từ tận cùng bằng "-y" như "study" hay "play", ta GIỮ NGUYÊN "y" rồi thêm "-ing" -> "studying"!',
        points: 100,
      },
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp thành câu đúng ở Thì Hiện Tại Tiếp Diễn:',
        ttsText: 'I am reading an interesting book now.',
        correctAnswer: 'I am reading an interesting book now',
        explanationVi:
          'Chủ ngữ "I" đi với "am + reading" + tân ngữ "an interesting book" + trạng từ "now".',
        points: 100,
      },
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp thành câu phủ định đúng ở Thì Hiện Tại Tiếp Diễn:',
        ttsText: 'They are not watching television right now.',
        correctAnswer: 'They are not watching television right now',
        explanationVi:
          'Câu phủ định Hiện Tại Tiếp Diễn: "They + are not + V-ing (watching) + television + right now".',
        points: 100,
      },
      {
        questionType: 'word_order',
        prompt: 'Sắp xếp thành câu hỏi đúng ở Thì Hiện Tại Tiếp Diễn (?):',
        ttsText: 'What is your sister doing now?',
        correctAnswer: 'What is your sister doing now',
        explanationVi:
          'Câu hỏi có từ để hỏi: "What + is + chủ ngữ (your sister) + V-ing (doing) + now?".',
        points: 100,
      },
    ],
  },
  {
    id: 'royal-arena-boss',
    slug: 'royal-arena-boss',
    title: 'Đấu Trường Hoàng Gia (Tổng Hợp)',
    monsterName: 'Trùm Hoàng Gia Phước Tân',
    monsterSprite: 'royal-boss',
    description:
      'Đại chiến 12 câu hỏi ngẫu nhiên tổng hợp toàn bộ Từ vựng & Ngữ pháp Tiếng Anh 6 để giành ngôi Quốc Vương!',
    isRoyalArena: true,
    isPublished: true,
    sortOrder: 6,
    questions: [],
  },
];
