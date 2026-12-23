/** Holds LOINC-to-PFE category mappings, ICF display labels, and the Connectathon instruments that convert mapped items only. */
import type { Coding } from 'fhir/r4'

export type PfeAssessmentCategory = 'functional-status' | 'cognitive-status'

const disabilityStatusCategoryCodings: readonly Coding[] = [{
  system: 'https://globalalliantinc.com/enhancing-oncology-model/CodeSystem/eom-observation-category',
  code: 'patient-reported-disability-status',
}]

export const pfeMappedItemsOnlyQuestionnaires: ReadonlySet<string> = new Set([
  'https://example.org/fhir/Questionnaire/pacio-ds-standalone-acs6-eom',
  'https://example.org/fhir/Questionnaire/pacio-ds-orgb-motown-home-health-agency-pcdq8-eom',
  // The machine names also identify imported copies whose canonical URL was replaced.
  'PACIODSStandaloneACS6EOM',
  'PACIODSOrgBMotownHomeHealthAgencyPCDQ8EOM',
])

export const pfeAssessmentMappings: Readonly<Record<string, {
  categories: readonly PfeAssessmentCategory[]
  domains: readonly string[]
  additionalCategoryCodings?: readonly Coding[]
} | undefined>> = {
  '44253-3': { categories: ['cognitive-status'], domains: ['b167'] },
  '44252-5': { categories: ['cognitive-status'], domains: ['b140'] },
  '44258-2': { categories: ['cognitive-status'], domains: ['b180'] },
  '44251-7': { categories: ['cognitive-status'], domains: ['b130'] },
  '44254-1': { categories: ['cognitive-status'], domains: ['b130'] },
  '44259-0': { categories: ['cognitive-status'], domains: ['b134'] },
  '44255-8': { categories: ['cognitive-status'], domains: ['b152'] },
  '44250-9': { categories: ['cognitive-status'], domains: ['b130'] },
  '44260-8': { categories: ['cognitive-status'], domains: ['b160'] },
  '52731-7': { categories: ['cognitive-status'], domains: ['b1440'] },
  '52732-5': { categories: ['cognitive-status'], domains: ['b1140'] },
  '52733-3': { categories: ['cognitive-status'], domains: ['b1140'] },
  '54609-3': { categories: ['cognitive-status'], domains: ['b1140'] },
  '52735-8': { categories: ['cognitive-status'], domains: ['b1440'] },
  '52736-6': { categories: ['cognitive-status'], domains: ['b1440'] },
  '52737-4': { categories: ['cognitive-status'], domains: ['b1440'] },
  '54614-3': { categories: ['cognitive-status'], domains: ['b1'] },
  '44261-6': { categories: ['cognitive-status'], domains: ['b1'] },
  '44249-1': { categories: ['cognitive-status'], domains: ['b152'] },
  '52491-8': { categories: ['cognitive-status'], domains: ['b144'] },
  '90473-0': { categories: ['functional-status'], domains: ['d4'] },
  '70184-7': { categories: ['cognitive-status'], domains: ['b1100'] },
  '70185-4': { categories: ['cognitive-status'], domains: ['b1140', 'b11420'] },
  '70186-2': { categories: ['cognitive-status'], domains: ['b147'] },
  '70188-8': { categories: ['functional-status'], domains: ['b2100'] },
  '70187-0': { categories: ['functional-status'], domains: ['b210', 'b215'] },
  '70189-6': { categories: ['functional-status'], domains: ['b7300', 'b7350'] },
  '70190-4': { categories: ['functional-status'], domains: ['b7301', 'b7351'] },
  '70191-2': { categories: ['functional-status'], domains: ['b7301', 'b7351'] },
  '70192-0': { categories: ['functional-status'], domains: ['b760'] },
  '70193-8': { categories: ['functional-status'], domains: ['b2703'] },
  '70194-6': { categories: ['cognitive-status'], domains: ['d310', 'd315', 'd345'] },
  '70195-3': { categories: ['cognitive-status'], domains: ['d330'] },
  '70196-1': { categories: ['cognitive-status'], domains: [] },
  '72089-6': { categories: ['functional-status'], domains: [] },
  '95019-6': { categories: ['functional-status'], domains: ['d550'] },
  '95018-8': { categories: ['functional-status'], domains: ['d5201'] },
  '95017-0': { categories: ['functional-status'], domains: ['d530'] },
  '95015-4': { categories: ['functional-status'], domains: ['d510'] },
  '95014-7': { categories: ['functional-status'], domains: ['d5400', 'd5401'] },
  '95013-9': { categories: ['functional-status'], domains: ['d5400', 'd5401'] },
  '95012-1': { categories: ['functional-status'], domains: ['d5402', 'd5403'] },
  '45606-1': { categories: ['functional-status'], domains: ['d520'] },
  '89398-2': { categories: ['functional-status'], domains: ['d4107'] },
  '89394-1': { categories: ['functional-status'], domains: ['d410'] },
  '85927-2': { categories: ['functional-status'], domains: ['d410'] },
  '89392-5': { categories: ['functional-status'], domains: ['d410'] },
  '89414-7': { categories: ['functional-status'], domains: ['d420'] },
  '89390-9': { categories: ['functional-status'], domains: ['d420'] },
  '101325-9': { categories: ['functional-status'], domains: ['d420'] },
  '89412-1': { categories: ['functional-status'], domains: ['d420'] },
  '89385-9': { categories: ['functional-status'], domains: ['d4500'] },
  '89381-8': { categories: ['functional-status'], domains: ['d450'] },
  '89383-4': { categories: ['functional-status'], domains: ['d4501'] },
  '89379-2': { categories: ['functional-status'], domains: ['d4502'] },
  '89420-4': { categories: ['functional-status'], domains: ['d451'] },
  '89416-2': { categories: ['functional-status'], domains: ['d451'] },
  '89418-8': { categories: ['functional-status'], domains: ['d451'] },
  '89402-2': { categories: ['functional-status'], domains: ['d4400'] },
  '95738-1': { categories: ['functional-status'], domains: ['d465'] },
  '86677-2': { categories: ['cognitive-status'], domains: ['b5105'] },
  '95737-3': { categories: ['cognitive-status'], domains: ['d330'] },
  '54602-8': { categories: ['cognitive-status'], domains: ['d310'] },
  // Historical mapping note from pseudoEHR for a legacy item without a LOINC mapping.
  // NOTE: mbi should not get an ICF code, setting to NA for the moment even though not in vaue set
  //   us_core_category: functional-status
  // Historical mapping note from pseudoEHR for a legacy item without a LOINC mapping.
  // NOTE: assessment_date should not get an ICF code, setting to NA for the moment even though not in vaue set
  //   us_core_category: functional-status
  // PROMIS short form - global - version 1.1
  '85524-7': { categories: ['functional-status', 'cognitive-status'], domains: ['b', 'd'] },
  // PROMIS-10 Global 01 - General Health - In general, would you say your health is
  '61577-3': { categories: ['functional-status'], domains: ['b'] },
  // PROMIS-10 Global 02 - Quality of Life - In general, would you say your quality of life is
  '61578-1': { categories: ['cognitive-status'], domains: ['d'] },
  // PROMIS-10 Global 03 - Physical Health Rating - In general, how would you rate your physical health?
  '61579-9': { categories: ['functional-status'], domains: ['b'] },
  // PROMIS-10 Global 04 - Mental Health Rating - In general, how would you rate your mental health, including your mood and your ability to think?
  '61580-7': { categories: ['cognitive-status'], domains: ['b1'] },
  // PROMIS-10 Global 05 - Social Satisfaction - In general, how would you rate your satisfaction with your social activities and relationships?
  '61581-5': { categories: ['cognitive-status'], domains: ['d'] },
  // PROMIS-10 Global 06 - Physical Activities - To what extent are you able to carry out your everyday physical activities such as walking, climbing stairs,
  // carrying groceries, or moving a chair?
  '61582-3': { categories: ['functional-status'], domains: ['d'] },
  // PROMIS-10 Global 07 - Pain - How would you rate your pain on average?
  '61583-1': { categories: ['functional-status'], domains: ['b2'] },
  // PROMIS-10 Global 08 - Fatigue - How would you rate your fatigue on average?
  '61584-9': { categories: ['functional-status'], domains: ['b'] },
  // PROMIS-10 Global 09 - Social Roles (Performance) - In general, please rate how well you carry out your usual social activities and roles. (This includes
  // activities at home, at work and in your community, and responsibilities as a parent, child, spouse, employee, friend, etc.)
  '61585-6': { categories: ['functional-status'], domains: ['d'] },
  // PROMIS-10 Global 10 - Emotional Problems - How often have you been bothered by emotional problems such as feeling anxious, depressed or irritable?
  '61586-4': { categories: ['cognitive-status'], domains: ['b152'] },
  // PROMIS-10 Global Physical Health (GPH) score
  '71972-4': { categories: ['functional-status'], domains: ['b'] },
  // PROMIS-10 Global Mental Health (GMH) score
  '71970-8': { categories: ['cognitive-status'], domains: ['b1'] },
  // PROMIS-10 Global Physical Health (GPH) score T-score
  '71971-6': { categories: ['functional-status'], domains: ['b'] },
  // PROMIS-10 Global Mental Health (GMH) score T-score
  '71969-0': { categories: ['cognitive-status'], domains: ['b1'] },
  // GAD-9 Over the last 2 weeks, how often have you been bothered by: Feeling nervous, anxious or on edge
  '69725-0': { categories: ['cognitive-status'], domains: ['b152'] },
  // GAD-9 Over the last 2 weeks, how often have you been bothered by: Not being able to stop or control worrying
  '68509-9': { categories: ['cognitive-status'], domains: ['b1521'] },
  // GAD-9 Over the last 2 weeks, how often have you been bothered by: Worrying too much about different things
  '69733-4': { categories: ['cognitive-status'], domains: ['b152'] },
  // GAD-9 Over the last 2 weeks, how often have you been bothered by: Trouble relaxing
  '69734-2': { categories: ['cognitive-status'], domains: ['d920'] },
  // GAD-9 Over the last 2 weeks, how often have you been bothered by: Being so restless that it is hard to sit still
  '69735-9': { categories: ['cognitive-status'], domains: ['b1470'] },
  // GAD-9 Over the last 2 weeks, how often have you been bothered by: Becoming easily annoyed or irritated
  '69689-8': { categories: ['cognitive-status'], domains: ['b126'] },
  // GAD-9 Over the last 2 weeks, how often have you been bothered by: Feeling afraid as if something awful might happen
  '69736-7': { categories: ['cognitive-status'], domains: ['b152'] },
  // GAD-9 Total GAD-7 score
  '70274-6': { categories: ['cognitive-status'], domains: ['b152'] },
  // GAD-9 If you checked off any problems, how difficult have these problems made it for you to do your work, take care of things at home, or get along with other people?
  // There is no exact LOINC code for this so we won't map it... https://loinc.org/69722-7 is close but a different questionnaire
  // If we did map it it would be to ICF category 'd' and US Core Category cognitive-status
  // Provisional CAT 44 categories for ACS-6 and PCDQ disability status questions.
  '69856-3': { categories: ['functional-status'], domains: [], additionalCategoryCodings: disabilityStatusCategoryCodings }, // Hearing
  '69857-1': { categories: ['functional-status'], domains: [], additionalCategoryCodings: disabilityStatusCategoryCodings }, // Vision
  '69858-9': { categories: ['cognitive-status'], domains: [], additionalCategoryCodings: disabilityStatusCategoryCodings }, // Cognition
  '69859-7': { categories: ['functional-status'], domains: [], additionalCategoryCodings: disabilityStatusCategoryCodings }, // Mobility
  '69860-5': { categories: ['functional-status'], domains: [], additionalCategoryCodings: disabilityStatusCategoryCodings }, // Self-care
  '69861-3': { categories: ['functional-status'], domains: [], additionalCategoryCodings: disabilityStatusCategoryCodings }, // Independent living
  '98068-0': { categories: ['functional-status'], domains: [], additionalCategoryCodings: disabilityStatusCategoryCodings }, // Communication
  '98078-9': { categories: ['functional-status'], domains: [], additionalCategoryCodings: disabilityStatusCategoryCodings }, // Reading or writing
  '98079-7': { categories: ['functional-status'], domains: [], additionalCategoryCodings: disabilityStatusCategoryCodings }, // Accommodation needs
}
export const pfeDomainDisplays: Readonly<Record<string, string | undefined>> = {
  b: "Body functions",
  b1: "Mental functions",
  b1100: "State of consciousness",
  b1140: "Orientation to time",
  b11420: "Orientation to self",
  b126: "Temperament and personality functions",
  b130: "Energy and drive functions",
  b134: "Sleep functions",
  b140: "Attention functions",
  b144: "Memory functions",
  b1440: "Short-term memory",
  b147: "Psychomotor functions",
  b1470: "Psychomotor control",
  b152: "Emotional functions",
  b1521: "Regulation of emotion",
  b160: "Thought functions",
  b167: "Mental functions of language",
  b180: "Experience of self and time functions",
  b2: "Sensory functions and pain",
  b210: "Seeing functions",
  b2100: "Visual acuity functions",
  b215: "Functions of structures adjoining the eye",
  b2703: "Sensitivity to a noxious stimulus",
  b5105: "Swallowing",
  b7300: "Power of isolated muscles and muscle groups",
  b7301: "Power of muscles of one limb",
  b7350: "Tone of isolated muscles and muscle groups",
  b7351: "Tone of muscles of one limb",
  b760: "Control of voluntary movement functions",
  d: "Activities and participation",
  d310: "Communicating with - receiving - spoken messages",
  d315: "Communicating with - receiving - nonverbal messages",
  d330: "Speaking",
  d345: "Writing messages",
  d4: "Mobility",
  d410: "Changing basic body position",
  d4107: "Rolling over",
  d420: "Transferring oneself",
  d4400: "Picking up",
  d450: "Walking",
  d4500: "Walking short distances",
  d4501: "Walking long distances",
  d4502: "Walking on different surfaces",
  d451: "Going up and down stairs",
  d465: "Moving around using equipment",
  d510: "Washing oneself",
  d520: "Caring for body parts",
  d5201: "Caring for teeth",
  d530: "Toileting",
  d5400: "Putting on clothes",
  d5401: "Taking off clothes",
  d5402: "Putting on footwear",
  d5403: "Taking off footwear",
  d550: "Eating",
  d920: "Recreation and leisure",
}
