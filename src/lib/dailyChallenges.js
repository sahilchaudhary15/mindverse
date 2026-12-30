// "Today Challenge": one quick this-or-that question a day. Same question for everyone (the day changes at midnight India time).
export const CHALLENGES = [
  ['Be able to fly', 'Be invisible'],
  ['Never use social media again', 'Never watch a movie again'],
  ['Travel to the past', 'Travel to the future'],
  ['Talk to animals', 'Speak every human language'],
  ['Live on the Moon', 'Live under the ocean'],
  ['Always be 10 minutes late', 'Always be 20 minutes early'],
  ['Have unlimited pizza', 'Have unlimited ice cream'],
  ['Read minds', 'See the future'],
  ['Be famous', 'Be super smart'],
  ['No exams ever', 'No homework ever'],
  ['Pause time', 'Rewind time'],
  ['A pet dragon', 'A pet robot'],
  ['Never feel cold', 'Never feel hot'],
  ['Be a superhero', 'Be a genius inventor'],
  ['Know how you will die', 'Know when you will die'],
  ['Only whisper', 'Only shout'],
  ['Explore space', 'Explore the deep sea'],
  ['A day with no phone', 'A day with no internet'],
  ['Be the best player in a team', 'Be the captain of a team'],
  ['Meet an alien', 'Meet a time traveller'],
  ['Live without music', 'Live without movies'],
  ['Teleport anywhere', 'Get 10 extra hours every day'],
  ['Be a detective', 'Be an astronaut'],
  ['Eat only sweet food', 'Eat only spicy food'],
  ['Win a lottery today', 'Get a job you love'],
  ['Have a photographic memory', 'Be able to learn anything in a day'],
  ['Always tell the truth', 'Always get away with a lie'],
  ['Be a cat for a day', 'Be a bird for a day'],
  ['Cook like a chef', 'Sing like a star'],
  ['Have super speed', 'Have super strength'],
  ['Go back to school age', 'Skip to age 30'],
  ['A world with no rules', 'A world with no secrets'],
  ['Live in a treehouse', 'Live in a spaceship'],
  ['Be able to breathe underwater', 'Be able to survive in space'],
  ['Have a rewind button for life', 'Have a pause button for life'],
  ['Open a mystery box', 'Take a sure small prize'],
  ['Be the funniest person', 'Be the smartest person'],
  ['Rain on every weekend', 'Rain on every weekday'],
  ['Meet your future self', 'Meet your past self'],
  ['Invent something that changes the world', 'Discover something that changes science'],
];

// India time (UTC+5:30), so a new challenge starts at 12:00 AM IST.
export const dayNumber = (now = new Date()) => Math.floor((now.getTime() + 19800000) / 86400000);

export function todayChallenge(now = new Date()) {
  const day = dayNumber(now);
  return { day, options: CHALLENGES[day % CHALLENGES.length] };
}
