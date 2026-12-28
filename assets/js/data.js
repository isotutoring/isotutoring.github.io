/* ISO site content. Edit this file to update the website; no other file needs to change. */
window.MSTO = {
  email: "isthmustutoring@gmail.com",         // shown on the site and in the apps, and used when someone sends through their own email app
  // The request backend’s web address (backend/README.md). With it, Send Request and Send Message deliver straight to ISO;
  // leave it empty and both buttons open the visitor’s email app instead.
  endpoint: "https://script.google.com/macros/s/AKfycbyDzyASpWZBMW6VFoyw6fIXA-zqXu5GhbysnqiFtssjV2dy8T2aZrjDsqsahtKl1iu2yw/exec",
  // The Client ID of the website's Google sign-in, for the Officer Dashboard at officers/ and the Student and Tutor
  // Sign-In at account/ (set it up with backend/README.md).
  // It isn't a secret: Google accepts it only on the website addresses you list when you create it.
  googleClientId: "1012348973585-5flt8l2ar05iauqghecl6jgbfqb643j9.apps.googleusercontent.com",
  typeform: "https://form.typeform.com/to/O9Zp1TKj",
  // ISO's own pages, linked at the bottom of every page. Leave one empty ("") to hide it.
  social: {instagram: "https://www.instagram.com/isotutoring/", linkedin: "https://www.linkedin.com/company/isotutoring/"},

  // The people who run ISO. An empty name shows as an open spot. On the website the first of the team stands in the middle and
  // the others go round them (with five to seven people; with fewer or more it's plain rows of cards).
  //   photo  their picture, put in assets/img/team, like "assets/img/team/oscar.jpg". Until there is one, their initials show.
  //   bio    a sentence or two for the back of their card
  team: [
    {name:"Oscar Kim", role:"CEO", full:"Chief Executive Officer", bio:"", photo:""},
    {name:"Atticus Wykle", role:"COO", full:"Chief Operating Officer", bio:"", photo:""},
    {name:"", role:"CPO", full:"Chief People Officer", bio:"", photo:""},
    {name:"", role:"CMO", full:"Chief Marketing Officer", bio:"", photo:""},
    {name:"Raphael Shelef", role:"CAO", full:"Chief Academic Officer", bio:"", photo:""},
    {name:"Daniel Lee", role:"CDO", full:"Chief Development Officer", bio:"", photo:""},
    {name:"", role:"CGO", full:"Chief Growth Officer", bio:"", photo:""}
  ],
  leads: [
    {name:"", role:"English Lead", full:"Lead Tutor", bio:"", photo:""},
    {name:"", role:"Math Lead", full:"Lead Tutor", bio:"", photo:""},
    {name:"Eli Li", role:"Science Lead", full:"Lead Tutor", bio:"", photo:""},
    {name:"Karsten Erisman", role:"Social Studies Lead", full:"Lead Tutor", bio:"", photo:""},
    {name:"Niles Tangen", role:"Language Lead", full:"Lead Tutor", bio:"", photo:""}
  ],
  tutors: [ // e.g. {name:"Jane Doe", role:"Tutor", full:"Algebra, Geometry", bio:""}
  ],

  // Pictures of ISO tutoring for the Home page, up to four, once everyone in them has said it's OK. Put them in assets/img/photos, like
  // {src:"assets/img/photos/library.jpg", alt:"Two students at a library table with a math book", caption:"Algebra at the library"}
  photos: [
  ],

  subjects: [
    {n:"Reading", d:"Humanities", g:"English", t:"Comprehension, vocabulary, and strategies for reading with confidence."},
    {n:"Writing", d:"Humanities", g:"English", t:"Essays, grammar, structure, and revising drafts."},
    {n:"U.S. History", d:"Humanities", g:"Social Studies", t:"Key events, documents, and ideas that shaped the United States."},
    {n:"World History", d:"Humanities", g:"Social Studies", t:"Civilizations, turning points, and how the world connects."},
    {n:"Economics", d:"Humanities", g:"Social Studies", t:"Supply and demand, markets, and personal finance basics."},
    {n:"Spanish", d:"Humanities", g:"Languages", t:"Vocabulary, grammar, conversation, and reading in Spanish."},
    {n:"French", d:"Humanities", g:"Languages", t:"Vocabulary, grammar, conversation, and reading in French."},
    {n:"Biology", d:"STEM", g:"Science", t:"Cells, genetics, ecology, and the living world."},
    {n:"Chemistry", d:"STEM", g:"Science", t:"Atoms, reactions, equations, and lab concepts."},
    {n:"Physics", d:"STEM", g:"Science", t:"Motion, forces, energy, and how things work."},
    {n:"Environmental Science", d:"STEM", g:"Science", t:"Ecosystems, climate, and people’s impact on the planet."},
    {n:"Pre-Algebra", d:"STEM", g:"Math", t:"Fractions, ratios, integers, and the step into algebra."},
    {n:"Algebra", d:"STEM", g:"Math", t:"Equations, functions, and graphing."},
    {n:"Geometry", d:"STEM", g:"Math", t:"Shapes, proofs, angles, and measurement."},
    {n:"Trigonometry", d:"STEM", g:"Math", t:"Triangles, the unit circle, and trig functions."},
    {n:"Precalculus", d:"STEM", g:"Math", t:"Functions, limits, and the foundations of calculus."},
    {n:"Calculus", d:"STEM", g:"Math", t:"Derivatives, integrals, and rates of change."}
  ],

  // The site as a periodic table: each page is an element with a symbol and a family.
  pages: {home:["Is","Start"], mission:["Mi","About"], team:["Tm","About"], tutors:["Tu","About"], resources:["Rs","Learn"], book:["Bk","Act"], map:["Mp","Explore"],
          faq:["Fq","Help"], safety:["Sf","Help"], news:["Nw","Explore"], terms:["Tc","Help"], privacy:["Pv","Help"], contact:["Ct","Act"]},

  resources: [ // s is the category: Math, Science, English, Social Studies, Languages, Coding, Test Prep, Local, For Tutors
    {t:"Khan Academy", d:"Free lessons and practice for math, science, history, and more, from kindergarten through AP.", u:"https://www.khanacademy.org", s:"Math"},
    {t:"Desmos Graphing Calculator", d:"A free online graphing calculator for algebra, trigonometry, and calculus.", u:"https://www.desmos.com/calculator", s:"Math"},
    {t:"GeoGebra", d:"Free graphing, geometry, and 3D math tools, with ready-made activities.", u:"https://www.geogebra.org", s:"Math"},
    {t:"Art of Problem Solving: Alcumus", d:"Free adaptive problem sets for students who want a challenge in math.", u:"https://artofproblemsolving.com/alcumus", s:"Math"},
    {t:"Wolfram|Alpha", d:"Work through math and science questions and check each step.", u:"https://www.wolframalpha.com", s:"Math"},
    {t:"Paul's Online Math Notes", d:"Free notes, worked examples, and practice problems for algebra through calculus.", u:"https://tutorial.math.lamar.edu", s:"Math"},
    {t:"PhET Simulations", d:"Free interactive science and math simulations from the University of Colorado Boulder.", u:"https://phet.colorado.edu", s:"Science"},
    {t:"CK-12", d:"Free textbooks, videos, and practice for biology, chemistry, physics, and more.", u:"https://www.ck12.org", s:"Science"},
    {t:"HHMI BioInteractive", d:"Free biology videos, interactive lessons, and real data activities.", u:"https://www.biointeractive.org", s:"Science"},
    {t:"NASA Space Place", d:"Games, activities, and clear explanations of space and Earth science.", u:"https://spaceplace.nasa.gov", s:"Science"},
    {t:"OpenStax", d:"Free, peer-reviewed textbooks for high school and college courses.", u:"https://openstax.org", s:"Science"},
    {t:"Ptable", d:"An interactive periodic table with element properties, electron orbitals, and isotopes.", u:"https://ptable.com", s:"Science"},
    {t:"Purdue OWL", d:"Clear guides to grammar, essay writing, and citation styles like MLA and APA.", u:"https://owl.purdue.edu", s:"English"},
    {t:"CommonLit", d:"Free reading passages with questions for grades 3–12.", u:"https://www.commonlit.org", s:"English"},
    {t:"ReadWorks", d:"Free reading passages and comprehension questions for K–⁠12.", u:"https://www.readworks.org", s:"English"},
    {t:"Project Gutenberg", d:"Tens of thousands of free ebooks, including many classics read in school.", u:"https://www.gutenberg.org", s:"English"},
    {t:"Storyline Online", d:"Picture books read aloud by actors, for young readers.", u:"https://storylineonline.net", s:"English"},
    {t:"Crash Course", d:"Short, lively videos on U.S. History, World History, Economics, and more.", u:"https://thecrashcourse.com", s:"Social Studies"},
    {t:"Library of Congress for Teachers", d:"Primary sources, historic photos, and maps for history projects.", u:"https://www.loc.gov/programs/teachers/", s:"Social Studies"},
    {t:"iCivics", d:"Free games and lessons that explain how government works.", u:"https://www.icivics.org", s:"Social Studies"},
    {t:"Smithsonian Learning Lab", d:"Images, recordings, and texts from Smithsonian museums for research projects.", u:"https://learninglab.si.edu", s:"Social Studies"},
    {t:"DocsTeach", d:"Primary sources from the National Archives, with activities for exploring history.", u:"https://www.docsteach.org", s:"Social Studies"},
    {t:"SpanishDict", d:"A free Spanish dictionary, translator, and verb conjugation guide.", u:"https://www.spanishdict.com", s:"Languages"},
    {t:"WordReference", d:"Dictionaries and forums for French, Spanish, and other languages.", u:"https://www.wordreference.com", s:"Languages"},
    {t:"Duolingo", d:"Free bite-size lessons for Spanish, French, and many other languages.", u:"https://www.duolingo.com", s:"Languages"},
    {t:"Conjuguemos", d:"Free practice for verb conjugations and vocabulary in Spanish, French, German, and more.", u:"https://conjuguemos.com", s:"Languages"},
    {t:"Code.org", d:"Free computer science courses and Hour of Code activities for every grade.", u:"https://code.org", s:"Coding"},
    {t:"Scratch", d:"Create stories, games, and animations with block coding, from MIT.", u:"https://scratch.mit.edu", s:"Coding"},
    {t:"freeCodeCamp", d:"Free coding lessons and projects, from your first web page to Python.", u:"https://www.freecodecamp.org", s:"Coding"},
    {t:"CS50x", d:"Harvard's free introduction to computer science, with lectures and problem sets.", u:"https://cs50.harvard.edu/x/", s:"Coding"},
    {t:"SAT Practice from College Board", d:"Official full-length digital SAT and PSAT practice tests.", u:"https://satsuite.collegeboard.org/practice", s:"Test Prep"},
    {t:"Bluebook", d:"College Board's app for the digital SAT and PSAT, with full-length practice tests.", u:"https://bluebook.collegeboard.org", s:"Test Prep"},
    {t:"Madison Public Library", d:"Homework help, study spaces, and free online learning tools with a library card.", u:"https://www.madisonpubliclibrary.org", s:"Local"},
    {t:"BadgerLink", d:"Wisconsin’s free online library of articles, ebooks, and research databases.", u:"https://badgerlink.dpi.wi.gov", s:"Local"},
    {t:"PBS Wisconsin Education", d:"Free videos, games, and lessons made for Wisconsin students and classrooms.", u:"https://pbswisconsineducation.org", s:"Local"},
    {t:"Edutopia", d:"Practical, research-based strategies for teaching and explaining ideas well.", u:"https://www.edutopia.org", s:"For Tutors"},
    {t:"Reading Rockets", d:"Research-based ways to help young readers build skills.", u:"https://www.readingrockets.org", s:"For Tutors"},
    {t:"TED-Ed", d:"Short animated lessons that make tricky ideas easier to explain.", u:"https://ed.ted.com", s:"For Tutors"},
    {t:"The Learning Scientists", d:"Research-backed study strategies, like spaced practice and retrieval, explained simply.", u:"https://www.learningscientists.org", s:"For Tutors"}
  ],

  news: [ // type "News" or "Event", date like "2027-01-14"
  ],

  faq: [
    ["Who can get tutoring?", "Any K–⁠12 student in the Madison area. We focus on offering academic support to students who might not otherwise have access to it. We’re starting in Madison and plan to grow across the greater Madison area."],
    ["How much does it cost?", "Nothing. ISO is a not-for-profit, and tutoring is offered at no cost to families."],
    ["Is tutoring in person or online?", "Both. You can meet face to face in the Madison area, or join over video from home."],
    ["What happens at an Initial Consultation?", "It’s a first meeting with the student and a parent or guardian to talk about what the student needs and find the right tutor."],
    ["What if I need to reschedule or cancel?", "Use the links in your confirmation email, or <a href=\"account/?as=student\">sign in</a> to see your sessions and change them. If you’re stuck, <a href=\"#contact\">contact us</a>, and we’ll help."],
    ["Who are the tutors?", "Student volunteers who are passionate about helping others succeed. Each subject has a lead tutor who helps guide the others. Meet them on the <a href=\"#tutors\">Tutors</a> page."],
    ["What does the blue check mean?", "An ISO officer has verified that tutor: confirmed they’re a real student volunteer who agreed to our expectations. It isn’t a background check. An officer also reviews every other tutor before they’re listed."],
    ["How do I find the tutor nearest me?", "<a href=\"account/?as=student\">Sign in</a> and add a rough location: the school nearest you, or your device’s location rounded to about a kilometer. We show the tutors who meet closest to you. Tutors never see your location."],
    ["How do I become a tutor?", "Sign up with <a href=\"https://form.typeform.com/to/O9Zp1TKj\" target=\"_blank\" rel=\"noopener\">our form</a>, then <a href=\"account/?as=tutor\">make your tutor card</a>. Tutors build real skills and earn service hours for the time they give."]
  ],

  // the Privacy page, in plain words. {email} becomes ISO's email address.
  privacy: [
    ["The Short Version", "We collect only what we need to arrange tutoring and help families find tutors. We don’t sell it, we don’t show ads, and this website doesn’t track you."],
    ["What We Collect", "When you book a session or join the waitlist: the student’s name, a parent or guardian’s name, an email address, the grade, subject, main goal and format, the day and time you chose (or the days and time of day that work for you), the tutor you asked for, if any, and any notes you add. When you send a message: your name, your email, who you are (like a parent or a student), the topic, and your message."],
    ["Accounts", "When you sign in with Google, Google tells us your name, your email address, and an ID for your Google account, and nothing else. Families also tell us who’s signing up, the student’s first name and grade, the subjects they want help with, how they’d like to meet, the days that usually work if they want to say, and a rough location: the school nearest them, or their device’s location, rounded to about a kilometer before it leaves the device. We never ask for a home address. Tutors also tell us their age group and what goes on their card: first name and last initial, school, year, subjects, grades, the schools they can meet near, the days they’re usually free, and a short bio if they like. When a family signs in, they see the sessions booked with their own email, their tutor, and their student’s progress. When a tutor signs in, they see their service hours, and the sessions and students an officer has matched them with: the student’s first name, grade and subjects, the time, how they’d like to meet, and the days that usually work."],
    ["Notes After Sessions", "After a session, the tutor can write down what they worked on, how well each topic is going, what’s next, and a sentence or two for the family. Together, these notes are the student’s progress on the sign-in page. Only the family, the tutor who wrote them, and ISO officers can see them. If something in a note is wrong, tell us, and we’ll fix it or remove it."],
    ["How We Use It", "To reply to you, arrange and confirm sessions, match students with tutors, show families how it’s going and which tutors are nearest them, and show tutor cards on the website. Nothing else."],
    ["Emails We Send", "A confirmation when you book or join the waitlist, a reminder the day before a session, a note if a session moves or is cancelled, and an email when an officer matches a student with a tutor. Officers may also write to you about your request, your tutoring or your account, and we keep a copy of what they send. If you’d rather not get these emails, reply to any of them and tell us."],
    ["Who Can See It", "ISO officers, who arrange tutoring, and the tutor matched with your student, who gets what they need to help (like the student’s name, grade and subject). Tutor cards are public once an officer lists them, showing only what’s on the card. A tutor’s full name, email and age group stay with officers. Only officers see families’ accounts and locations: tutors never see where a family is. We don’t sell or share any of it with anyone else, unless the law requires it."],
    ["Where It’s Kept", "In ISO’s Google account: requests, accounts, matches and notes go into a Google Sheet that only ISO officers can open, and our emails go through Gmail."],
    ["How Long We Keep It", "We delete a family’s information within a year after our last session with them, or sooner if you ask. You can delete your account yourself at any time on the sign-in page. A family’s profile, match and progress are removed from our Sheet right away. Requests you already sent stay with our officers until they’re done. For tutors, we keep a record of the hours you tutor so we can confirm your service hours, and the notes you wrote stay with the families."],
    ["Students Under 13", "Students under 13 can’t make their own account. A parent or guardian signs up for them and fills in our forms. If we learn that a child under 13 has made an account, we delete it."],
    ["This Website", "No ads, no analytics, and no tracking cookies. Your browser remembers one thing: whether you chose the light or dark look. This website loads nothing from other companies except on the sign-in page, which uses Google Sign-In. Google runs that under its own privacy policy. Your device’s location is read only if you press Use My Location. The Become a Tutor form is run by Typeform, under its own privacy policy. The website is hosted by GitHub, which logs visitors’ IP addresses for security, under its own privacy policy."],
    ["Your Choices", "You can see, edit or delete your account at any time on the sign-in page. You can also ask to see, correct or delete anything else we have about you or your student. Email us at {email}, and we’ll take care of it."],
    ["Changes", "If we change how we handle information, we’ll update this page and the date at the top."]
  ],
  terms: [
    ["About ISO", "ISO, the Isthmus Student Organization, is a student-led not-for-profit that offers free K–⁠12 tutoring. By using this website, making an account, or requesting tutoring, you agree to these terms. If you don’t agree, please don’t use the website."],
    ["Our Tutoring", "Tutoring is provided by student volunteers. Tutors support learning, but they are not certified teachers or professionals, and we can’t guarantee specific grades or academic results."],
    ["Booking and Changes", "Choosing a time on this website is a request, not a confirmation. We confirm sessions by email. If you need to change or cancel, use the link in your confirmation email, sign in, or <a href=\"#contact\">contact us</a> as soon as you can."],
    ["Accounts", "You can make an account on the sign-in page, using your Google account. A parent or guardian can sign up for their student, and students 13 or older can sign up themselves. Students under 13 need a parent or guardian to sign up for them, and tutors under 18 need a parent’s or guardian’s permission. Keep your information accurate, use only your own account, and don’t share your sign-in. You can edit or delete your account at any time."],
    ["Finding a Tutor", "Finding the tutors near you uses a rough location you give us: the school nearest you, or your device’s location rounded to about a kilometer. Distances are estimates, measured in a straight line to the schools tutors list. Requesting a tutor asks for them. It doesn’t guarantee they’re available, and an officer confirms every match by email."],
    ["Tutor Cards and the Blue Check", "Tutors agree that their card is accurate and has no contact details. An officer reviews every card before it appears on the website. A blue check means an officer has verified the tutor: confirmed they’re a real student volunteer who agreed to our expectations. It isn’t a background check, a teaching credential, or a promise about any tutor’s conduct, so please use your own judgment too."],
    ["Safety", "In-person sessions should happen in public places, like a school or a public library, and a parent or guardian should know when and where every session happens. Don’t share home addresses, and don’t meet in private homes. If anything feels wrong, stop and tell us. In an emergency, call 911. Our <a href=\"#safety\">Safety &amp; Expectations</a> page has more."],
    ["Expectations", "Tutors, students, and families agree to follow the expectations on our <a href=\"#safety\">Safety &amp; Expectations</a> page, including respectful behavior. We may pause or end tutoring, hide a tutor card, or close an account if these terms or expectations aren’t met."],
    ["Parents and Guardians", "Students under 18 should have a parent or guardian’s permission to use ISO, and a parent or guardian takes part in the Initial Consultation. Parents and guardians are responsible for supervising their own children’s use of this website and of tutoring."],
    ["Information You Share", "When you make an account, contact us, or request a session, you share information such as names, email addresses, and a rough location. We use it to arrange tutoring and to help families find tutors, as our <a href=\"#privacy\">Privacy</a> page explains. Please share only what’s needed."],
    ["Volunteer Tutors", "Tutors who sign up on the sign-in page or with our form agree to the tutor expectations. They are volunteers, not ISO employees, and they earn service hours for the time they tutor, as recorded by ISO."],
    ["Using This Website", "Please use this website only to find, offer, and arrange tutoring. Don’t post anything false or harmful, or anyone else’s private information. Don’t try to break or overload the website, and don’t use it to contact students outside ISO’s process. Links to other websites, like those on our Resources page, are there for convenience. We don’t control those sites."],
    ["No Guarantees", "This website and our tutoring are offered free and “as is.” To the fullest extent the law allows, ISO makes no promises or warranties about them, including that the website will always be available, accurate, or free of errors."],
    ["Limits on Responsibility", "To the fullest extent the law allows, ISO, its officers, and its volunteers aren’t responsible for indirect or consequential losses, or for the conduct of anyone you meet through ISO. Nothing in these terms limits any responsibility that the law doesn’t allow to be limited."],
    ["Wisconsin Law", "These terms are governed by the laws of the State of Wisconsin."],
    ["Changes to These Terms", "We may update these terms from time to time. The date at the top of this page shows when they last changed."],
    ["Questions", "If you have questions about these terms, <a href=\"#contact\">contact us</a>."]
  ],

  // The usual booking times. Keys are weekdays (0 = Sunday … 6 = Saturday). Once officers set their hours on the
  // Officer Dashboard (Your Hours), the Book page offers their times instead, and these are used only if it can't reach them.
  avail: {1:["3:30 PM","4:30 PM","5:30 PM"],2:["3:30 PM","4:30 PM","5:30 PM"],3:["3:30 PM","4:30 PM","5:30 PM"],4:["3:30 PM","4:30 PM","5:30 PM"],6:["10:00 AM","11:00 AM","1:00 PM"]},
  blocked: [],            // dates with no sessions, like "2026-12-24"
  minDays: 2, maxWeeks: 8,

  // Map pins. lat/lon place them on the 3D map; x and y are for the flat map shown when 3D is unavailable.
  pins: [
    {id:"downtown", sym:"Dt", lat:43.0747, lon:-89.3842, name:"Downtown", x:505, y:322, note:"The Capitol Square and the Isthmus between Lake Mendota and Lake Monona."},
    {id:"campus", sym:"Uw", lat:43.0754, lon:-89.4044, name:"UW–Madison Campus", x:365, y:324, note:"The University of Wisconsin–Madison campus along Lake Mendota."},
    {id:"west", sym:"We", lat:43.0732, lon:-89.4531, name:"West", x:215, y:368, note:"West of campus, toward Hilldale and Shorewood Hills."},
    {id:"middleton", sym:"Md", lat:43.0963, lon:-89.512, name:"Middleton", x:95, y:302, note:"West of Lake Mendota."},
    {id:"southwest", sym:"Sw", lat:43.0677, lon:-89.413, name:"Southwest", x:285, y:432, note:"The Monroe Street area near Lake Wingra."},
    {id:"east", sym:"Ea", lat:43.0977, lon:-89.3547, name:"East", x:615, y:300, note:"East of the Capitol along East Washington Avenue."},
    {id:"monona", sym:"Mo", lat:43.0622, lon:-89.334, name:"Monona", x:808, y:478, note:"On the southeast shore of Lake Monona."},
    {id:"sunprairie", sym:"Sp", lat:43.1833, lon:-89.2128, name:"Sun Prairie", x:850, y:172, note:"Northeast of Madison."},
    {id:"fitchburg", sym:"Fb", lat:43.0021, lon:-89.4238, name:"Fitchburg", x:430, y:655, note:"South of the Beltline."}
  ],

  // High schools in the greater Madison area, placed from OpenStreetMap (© OpenStreetMap contributors). They show on both maps;
  // "short" is the name on the map itself, "about" shows when one is picked.
  schools: [
    {name:"Abundant Life Christian School", short:"Abundant Life", lat:43.0715, lon:-89.2982, about:"A private Christian school in Madison that includes a high school."},
    {name:"Capital High", short:"Capital High", lat:43.0689, lon:-89.4393, about:"A public high school in Madison, part of the Madison Metropolitan School District."},
    {name:"Edgewood High School", short:"Edgewood High", lat:43.06, lon:-89.4212, about:"A private Catholic high school in Madison."},
    {name:"La Follette High School", short:"La Follette High", lat:43.0644, lon:-89.32, about:"A public high school in Madison, part of the Madison Metropolitan School District."},
    {name:"Madison Country Day School", short:"Country Day", lat:43.1629, lon:-89.3861, about:"An independent school in Waunakee that includes a high school."},
    {name:"Madison East High School", short:"East High", lat:43.0976, lon:-89.3549, about:"A public high school in Madison, part of the Madison Metropolitan School District."},
    {name:"Madison West High School", short:"West High", lat:43.0688, lon:-89.4271, about:"A public high school in Madison, part of the Madison Metropolitan School District."},
    {name:"Malcolm Shabazz City High School", short:"Shabazz City High", lat:43.1171, lon:-89.3626, about:"A public high school in Madison, part of the Madison Metropolitan School District."},
    {name:"Middleton High School", short:"Middleton High", lat:43.1011, lon:-89.5067, about:"A public high school in Middleton, part of the Middleton-Cross Plains Area School District."},
    {name:"Sun Prairie East High School", short:"Sun Prairie East", lat:43.1728, lon:-89.2122, about:"A public high school in Sun Prairie, part of the Sun Prairie Area School District."},
    {name:"Sun Prairie West High School", short:"Sun Prairie West", lat:43.1832, lon:-89.2713, about:"A public high school in Sun Prairie, part of the Sun Prairie Area School District."},
    {name:"Vel Phillips Memorial High School", short:"Memorial High", lat:43.0642, lon:-89.5005, about:"A public high school in Madison, part of the Madison Metropolitan School District."},
    {name:"Verona Area High School", short:"Verona Area High", lat:42.9814, lon:-89.553, about:"A public high school in Verona, part of the Verona Area School District."}
  ],

  // More schools a tutor can choose when making a card, besides the high schools above. These aren’t on the map. Add any
  // school your tutors go to, in plain letters (a regular hyphen, not a long dash), and it joins the list in ABC order.
  moreSchools: ["Belleville High School", "Cambridge High School", "Clark Street Community School", "Deerfield High School", "DeForest High School",
    "Impact Christian Academy", "Marshall High School", "McFarland High School", "MG21 Liberal Arts Charter School", "Monona Grove High School",
    "Mount Horeb High School", "Oregon High School", "Prairie Phoenix Academy", "St. Ambrose Academy", "Stoughton High School", "Waunakee Community High School",
    "Wisconsin Heights High School"],
  colleges: ["Edgewood University", "Madison College", "UW-Madison"]
};
