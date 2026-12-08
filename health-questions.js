/* Original Crossroads questions. Next steps adapted from the October 2026 Healthy Church Playbook. */
window.cfHealthQuestions=(()=>{
'use strict';
const playbook={file:'healthy-church-playbook.pdf',edition:'October 2026',reviewUrl:'https://calendly.com/jbeight-crossroadsfellowship/30min'};
const plays={
 "S1": {
  "number": "S1",
  "title": "Clarify Mission, Purpose, and Direction",
  "page": 16,
  "pdfPage": 18
 },
 "S2": {
  "number": "S2",
  "title": "Lead a Focused Strengthening Process",
  "page": 17,
  "pdfPage": 19
 },
 "S3": {
  "number": "S3",
  "title": "Build a Leadership Development Pathway",
  "page": 18,
  "pdfPage": 20
 },
 "S4": {
  "number": "S4",
  "title": "Align Age-Appropriate Discipleship",
  "page": 19,
  "pdfPage": 21
 },
 "S5": {
  "number": "S5",
  "title": "Align Stewardship with Mission",
  "page": 20,
  "pdfPage": 22
 },
 "S6": {
  "number": "S6",
  "title": "Engage the Right Strengthening Partner",
  "page": 21,
  "pdfPage": 23
 },
 "M1": {
  "number": "M1",
  "title": "Map Local, Statewide, and Global Mission",
  "page": 23,
  "pdfPage": 25
 }
};
const groups=[
 {
  "name": "Biblical Faithfulness",
  "prompt": "Are we governed by God’s Word?",
  "scripture": "2 Timothy 3:16–17; Matthew 28:19–20; 1 Corinthians 11:23–26",
  "items": [
   [
    "biblical-context",
    "Our preaching and teaching explain Scripture in its context.",
    "Review how we handle Scripture",
    "Name one specific need in handling Scripture faithfully. With a Crossroads leader, identify a trusted peer or suitable training partner, agree on the help needed, and ask a local leader to apply it to the next teaching outlines.",
    "Where does the text itself lead our teaching, and where might we be bringing our own preferences to it?",
    "S6"
   ],
   [
    "biblical-gospel",
    "The gospel of Jesus Christ is clear in our regular teaching.",
    "Listen for gospel clarity",
    "Begin a leadership conversation with Matthew 28:18–20 and Acts 1:8. Clarify how the gospel of Jesus Christ shapes the church’s mission, then review one teaching plan against that shared direction.",
    "Would a newcomer understand the good news of Jesus, rather than only advice about living better?",
    "S1"
   ],
   [
    "biblical-decisions",
    "Our leaders use Scripture to guide ministry decisions.",
    "Bring one decision back to Scripture",
    "Return to the biblical mission together. Choose one current ministry decision, distinguish biblical convictions from preferences, and explain how the decision serves the church’s agreed priorities.",
    "What would obedience to Scripture require of us in this decision?",
    "S1"
   ],
   [
    "biblical-obedience",
    "Our teaching helps people apply Jesus’ commands to everyday life.",
    "Connect teaching to obedience",
    "Bring the relevant discipleship leaders together. Name one command of Jesus that your ministries aim to cultivate across ages, then agree how teaching and relationships will help people practice it.",
    "How is what we teach shaping relationships, work, family life, or service?",
    "S4"
   ],
   [
    "biblical-ordinances",
    "Our church explains the biblical meaning of baptism and the Lord’s Supper.",
    "Explain the ordinances clearly",
    "Describe what a growing disciple should understand about baptism and the Lord’s Supper. Map where these truths are taught and who helps a new believer take the appropriate next step; address one gap.",
    "Do people understand what these practices communicate about Christ and following Him?",
    "S4"
   ]
  ]
 },
 {
  "name": "Spiritual Vitality",
  "prompt": "Are we depending on God and growing in love for Him?",
  "scripture": "Acts 2:42; Acts 4:23–31; John 15:4–5",
  "items": [
   [
    "spiritual-prayer",
    "Prayer shapes our ministry decisions.",
    "Make room for shared prayer",
    "Name one ministry decision where shared prayer needs more attention. Listen to the leaders’ experience, agree on a prayer rhythm to practice, assign a local owner, and review what you learn.",
    "How does our decision-making express dependence on God?",
    "S2"
   ],
   [
    "spiritual-worship",
    "Our gathered worship helps people depend on God.",
    "Listen to what our worship communicates",
    "Choose one observable concern about helping people depend on God in gathered worship. Listen to leaders and members, try one appropriate change in Scripture, prayer, or participation, and review it together.",
    "What helps our people respond to God beyond participating in a familiar service?",
    "S2"
   ],
   [
    "spiritual-repentance",
    "People in our church can acknowledge sin and seek spiritual help.",
    "Encourage honest repentance",
    "Bring discipleship leaders together to review how people seek spiritual help. Clarify a gracious route to pastoral care, restorative accountability, and appropriate safeguarding; address one gap in the handoff.",
    "Do our responses to struggling people encourage honesty and repentance?",
    "S4"
   ],
   [
    "spiritual-care",
    "Our members show practical care for one another.",
    "Follow up with care",
    "Map how the church’s ministries and relationships provide care across ages and life transitions. Identify one person or household who could fall through a gap, assign a responsible caregiver, and follow up.",
    "Who could be overlooked, and how would we know whether care actually reached them?",
    "S4"
   ],
   [
    "spiritual-daily",
    "Our church helps members develop regular patterns of Scripture reading and prayer.",
    "Encourage daily dependence on God",
    "Ask discipleship leaders to describe the Scripture and prayer practices they hope to cultivate. Agree how households, groups, and gathered teaching will reinforce one manageable practice, then review people’s experience.",
    "How are we helping people seek God throughout the week?",
    "S4"
   ]
  ]
 },
 {
  "name": "Disciple-Making",
  "prompt": "Are people following Jesus and helping others follow Him?",
  "scripture": "Matthew 28:19–20; Ephesians 4:11–16",
  "items": [
   [
    "disciples-new",
    "A new believer has a clear next step for learning to follow Jesus in our church.",
    "Trace a new believer’s next step",
    "Map a new believer’s route into learning obedience to Jesus, baptism, and life with the church. Identify a gap between ministries or relationships, then name someone to make a personal handoff and walk alongside the believer.",
    "Would that person know who will walk with them and what to do next?",
    "S4"
   ],
   [
    "disciples-relationships",
    "Members intentionally help other people grow in Christ.",
    "Strengthen one discipling relationship",
    "Bring discipleship leaders into one conversation about helping people disciple others. Identify one experienced believer and one person who wants to grow, arrange an introduction, and agree on Scripture, prayer, and follow-up.",
    "Who is helping someone else follow Jesus, and who needs an invitation?",
    "S4"
   ],
   [
    "disciples-learning",
    "Our Bible-learning ministries help people understand Scripture more deeply.",
    "Review one Bible-learning setting",
    "Map how classes, groups, households, and mentoring contribute to biblical understanding and obedience. Identify one gap or unnecessary duplication and agree how careful Bible learning, prayer, and fellowship will each receive appropriate attention.",
    "How could Bible learning, prayer, and fellowship each receive appropriate attention across our ministries?",
    "S4"
   ],
   [
    "disciples-serving",
    "Members receive help to use their gifts in serving others.",
    "Help one person take a serving step",
    "Identify one faithful, teachable person already serving or ready to begin. Offer a real ministry assignment with an opportunity to observe, practice, receive feedback, and gradually assume responsibility.",
    "Are we equipping people for ministry or simply filling vacancies?",
    "S3"
   ],
   [
    "disciples-fruit",
    "We can point to examples of people growing in obedience to Christ.",
    "Look for examples of growth",
    "Agree on the biblical convictions and practices your ministries aim to cultivate in a maturing disciple. Discuss concrete examples of growth, identify one gap in the pathway, and agree how to help people disciple others.",
    "What evidence of maturing disciples can we describe beyond attendance at activities?",
    "S4"
   ]
  ]
 },
 {
  "name": "Missional Focus",
  "prompt": "Are we actively participating in Christ’s mission?",
  "scripture": "Matthew 28:18–20; 1 Corinthians 15:3–4; Acts 1:8",
  "items": [
   [
    "mission-prayer",
    "Members regularly pray for people who do not yet follow Jesus.",
    "Pray for particular people",
    "Map one local need, one Indiana county, and one global people or place connected to your church. Choose a sustainable prayer responsibility and explain how it connects with the church’s relationships and participation.",
    "Whom are we praying for by name, and how are we staying involved in their lives?",
    "M1"
   ],
   [
    "mission-gospel",
    "Our members receive help to explain the gospel clearly.",
    "Practice explaining the gospel",
    "Bring discipleship leaders together to describe what a disciple should understand and practice in gospel witness. Identify where people learn to explain Christ’s death and resurrection and respond to questions, then address one training gap.",
    "Can our people explain who Jesus is, what He has done, and how someone responds to Him?",
    "S4"
   ],
   [
    "mission-neighbors",
    "Our church builds genuine relationships with people in our community.",
    "Listen to our neighbors",
    "Map the community relationships God has already entrusted to your church. Listen to a neighbor or local contact, choose one sustainable responsibility for witness and service, and name who will maintain the relationship.",
    "Whose lives do we understand, and whom do we still need to listen to?",
    "M1"
   ],
   [
    "mission-followup",
    "People exploring faith receive thoughtful follow-up from our church.",
    "Clarify our follow-up",
    "Map the handoff from someone’s first questions about Jesus into a relationship that helps them follow Him. Agree who will listen, answer questions, and offer the next conversation so the person is shepherded rather than lost between ministries.",
    "Does our follow-up help a person take a next step rather than merely enter a contact list?",
    "S4"
   ],
   [
    "mission-partnership",
    "Our church participates in gospel work beyond our own congregation as it is able.",
    "Strengthen one gospel partnership",
    "Map your church’s local, statewide, and global mission relationships. Choose one partnership needing deeper engagement and agree on a sustainable response through prayer, relationships, people, or resources.",
    "How does this partnership help us participate in Christ’s mission beyond ourselves?",
    "M1"
   ]
  ]
 },
 {
  "name": "Healthy Leadership",
  "prompt": "Are biblical leaders equipping others and preparing future leaders?",
  "scripture": "1 Timothy 3:1–13; Ephesians 4:11–12; 2 Timothy 2:2",
  "items": [
   [
    "leaders-character",
    "Biblical character qualifications guide our selection of leaders.",
    "Review how we recognize leaders",
    "Read the biblical leadership qualifications together. Define the character, doctrine, relationships, and skills expected in one leadership role, then agree how readiness will be observed through faithful service over time.",
    "Are faithfulness and character guiding our choices alongside ability?",
    "S3"
   ],
   [
    "leaders-together",
    "Our leaders share responsibility and work together with trust.",
    "Clarify a shared responsibility",
    "Name one recurring leadership responsibility where unclear ownership creates frustration. Listen to the leaders involved, agree on one improvement in responsibility and communication, assign a local owner, and set a review conversation.",
    "Where would clearer responsibilities and more honest communication strengthen trust?",
    "S2"
   ],
   [
    "leaders-accountability",
    "Our leaders are approachable when someone raises a concern.",
    "Make room to hear concerns",
    "Name an observable concern about how leaders listen and respond. Hear enough perspectives to understand the issue, choose one improvement in accountability or communication, and review its implementation with local leaders.",
    "Can people ask honest questions without being dismissed or pressured?",
    "S2"
   ],
   [
    "leaders-mentoring",
    "Developing leaders receive guidance while trying new ministry responsibilities.",
    "Offer a guided opportunity",
    "Invite one faithful, teachable person to observe, practice, receive feedback, and assume a manageable ministry responsibility. Name the leader who will coach that person and schedule the next feedback conversation.",
    "Who needs a guided opportunity rather than either no responsibility or too much too soon?",
    "S3"
   ],
   [
    "leaders-future",
    "We intentionally prepare future pastors or ministry leaders.",
    "Name a leadership-development next step",
    "Identify one person showing faithfulness, teachability, influence, and care. Define a next development step that addresses character and doctrine alongside ministry skill, with a real assignment and a named mentor.",
    "Whom are we preparing, and how will we discern both character and competence?",
    "S3"
   ]
  ]
 },
 {
  "name": "Sustainable Stewardship",
  "prompt": "Are we caring wisely for what God has entrusted to us?",
  "scripture": "1 Peter 4:10–11; 2 Timothy 2:2; 1 Corinthians 3:6–7",
  "items": [
   [
    "stewardship-priorities",
    "Our budget reflects our church’s ministry priorities.",
    "Connect spending to ministry priorities",
    "Review one major budget category against your church’s biblical mission and present priorities. Discuss one realistic adjustment that better supports discipleship, care, witness, leadership development, or multiplication.",
    "What do our spending decisions say about the ministry we are trying to carry out?",
    "S5"
   ],
   [
    "stewardship-accountability",
    "Financial decisions are explained with appropriate accountability.",
    "Review financial accountability",
    "Review one financial practice with the responsible leaders: spending authority, reporting, separation of duties, or regular review. Clarify ownership and agree on one improvement in trustworthy, transparent stewardship.",
    "Can leaders and members understand how entrusted resources are being cared for?",
    "S5"
   ],
   [
    "stewardship-people",
    "Ministry responsibilities are shared without continually overloading a few people.",
    "Review the load people carry",
    "Identify one responsibility carried by an overextended leader. Invite a faithful person into a guided process of observing, practicing, receiving feedback, and sharing that responsibility; review both people’s health and readiness.",
    "What are we asking people to carry that may be difficult to sustain?",
    "S3"
   ],
   [
    "stewardship-resources",
    "The places and equipment we use support the ministry God has given us.",
    "Review one practical ministry resource",
    "Name one observable problem in how space or equipment supports ministry. Listen to the people affected, choose one manageable improvement within the church’s means, assign a local owner, and review the result.",
    "Are our resources serving the ministry, and what can we improve within our means?",
    "S2"
   ],
   [
    "stewardship-continuity",
    "Essential ministry responsibilities can continue when a key leader is unavailable.",
    "Prepare one responsibility to be shared",
    "Choose one essential responsibility held by a single person. Identify a faithful potential leader, clarify the skills and character needed, and help that person observe, practice, and share the responsibility with feedback.",
    "What could stop if one person were absent, and what preparation would help the church continue faithfully?",
    "S3"
   ]
  ]
 }
];
const items=groups.flatMap((g,category)=>g.items.map((a,index)=>({id:a[0],statement:a[1],title:a[2],action:a[3],discussion:a[4],play:plays[a[5]],category,index,answerIndex:category*5+index})));
function recommendations(answers,priorities=[]){
 if(!Array.isArray(answers)||answers.length!==30||answers.some(n=>!Number.isInteger(n)||n<1||n>5))return [];
 const ranked=category=>items.filter(q=>q.category===category).sort((a,b)=>answers[a.answerIndex]-answers[b.answerIndex]||a.index-b.index);
 const chosen=[...new Set(priorities.filter(i=>Number.isInteger(i)&&i>=0&&i<6))].slice(0,2);
 if(chosen.length===1)return ranked(chosen[0]).slice(0,2);
 if(chosen.length===2)return chosen.map(i=>ranked(i)[0]);
 return groups.map((_,i)=>ranked(i)[0]).sort((a,b)=>answers[a.answerIndex]-answers[b.answerIndex]||a.category-b.category).slice(0,2);
}
return {groups,items,plays,playbook,recommendations,questionSet:'cf28-30-v1'};
})();
