// The rental agreement and liability waiver customers sign after booking, word for word from the client's paper forms.
// Each signature stores a snapshot of the wording it was signed with, so editing a clause here never changes a past
// signature. Bump `version` whenever the wording changes.

export type AgreementKind = "rental_agreement" | "liability_waiver";

export interface Agreement {
	kind: AgreementKind;
	version: string;
	title: string;
	/** Opening sentence; the signer's name fills the blank */
	intro: (name: string) => string;
	/** Each one is ticked separately, in place of the paper form's initials */
	clauses: string[];
}

const company = "Ophir Mobile Saunas (the “Company”)";

export const RENTAL_AGREEMENT: Agreement = {
	kind: "rental_agreement",
	version: "2026-12",
	title: "Rental Agreement",
	intro: (name) =>
		`I, ${name}, hereby acknowledge and agree to the following terms and conditions related to my rental of a mobile sauna from ${company} on a short-term basis.`,
	clauses: [
		"I understand that the use of the mobile sauna involves inherent risks and hazards, including but not limited to the risk of burns, fatigue, overheating, dehydration, loss of consciousness, and other injuries.",
		"I acknowledge that I am renting the mobile sauna solely at my own risk, and that I am solely responsible for my own safety and that of my guests while using the mobile sauna.",
		"I agree to follow all instructions provided by the Company regarding the proper use and operation of the mobile sauna. I understand that failure to follow these instructions may increase the risk of injury or damage to myself, my guests, or the mobile sauna, and that I will be held 100% liable for any such injury or damage.",
		"I agree to indemnify, defend, and hold harmless the Company, its officers, directors, employees, agents, and affiliates from and against any and all claims, damages, liabilities, injuries, and expenses, including but not limited to attorneys' fees and court costs, arising from my rental of the mobile sauna.",
		"I understand and agree to accept full responsibility for the safe use of the mobile sauna and for the safety of any person who may use the sauna while it is in my care.",
		"I acknowledge that the Company is not responsible for any injury or damage that may be caused by my use of the mobile sauna, whether due to a defect in the mobile sauna or otherwise, except to the extent caused by the gross negligence of the Company, its officers, directors, employees, agents, and/or affiliates.",
		"I acknowledge that the Company, its officers, directors, employees, agents, and/or affiliates are not responsible for any lost or stolen items, or any damage to personal property that occurs while using the mobile sauna.",
		"I agree to release, waive, and discharge the Company, its officers, directors, employees, agents, and/or affiliates from any and all claims, damages, liabilities, and expenses (including but not limited to attorneys' fees and court costs) arising from my rental of the mobile sauna and its use by myself, my guests, or others while it is in my care. I accept full responsibility for the safety of myself and my guests while using the mobile sauna.",
		"I understand that it is strictly forbidden to move the mobile sauna once it has been placed. Furthermore, I give express unrestricted permission to the Company, its officers, directors, employees, agents, and/or affiliates to enter my property to remove the sauna at the end of the rental period.",
		"I acknowledge that I am signing this waiver voluntarily of my own free will without any duress or coercion."
	]
};

export const LIABILITY_WAIVER: Agreement = {
	kind: "liability_waiver",
	version: "2026-12",
	title: "Liability Waiver",
	intro: (name) =>
		`I, ${name}, hereby acknowledge and agree to the following terms and conditions related to my use of a mobile sauna from ${company} on a short-term basis.`,
	clauses: [
		"I understand that the use of the mobile sauna involves inherent risks and hazards, including but not limited to the risk of burns, fatigue, overheating, dehydration, loss of consciousness, and other injuries.",
		"I acknowledge that I am using the mobile sauna solely at my own risk and that I am solely responsible for my own safety.",
		"I agree to follow all instructions provided by the Company regarding the proper use and operation of the mobile sauna. I understand that failure to follow these instructions may increase the risk of injury or damage to myself or the mobile sauna, and that I will be held 100% liable for any such injury or damage.",
		"I agree to indemnify, defend, and hold harmless the Company, its officers, directors, employees, agents, and affiliates from and against any and all claims, damages, liabilities, injuries, and expenses, including but not limited to attorneys' fees and court costs, arising from my use of the mobile sauna.",
		"I understand and agree to accept full responsibility for the safe use of the mobile sauna and for the safety of any person who may use the sauna while it is in my care.",
		"I acknowledge that the Company is not responsible for any injury or damage that may be caused by my use of the mobile sauna, whether due to a defect in the mobile sauna or otherwise, except to the extent caused by the gross negligence of the Company, its officers, directors, employees, agents, and/or affiliates.",
		"I acknowledge that the Company, its officers, directors, employees, agents, and/or affiliates are not responsible for any lost or stolen items, or any damage to personal property that occurs while using the mobile sauna.",
		"I agree to release, waive, and discharge the Company, its officers, directors, employees, agents, and/or affiliates from any and all claims, damages, liabilities, and expenses (including but not limited to attorneys' fees and court costs) arising from my use of the mobile sauna and its use by myself or others while it is in my care.",
		"I acknowledge that I am signing this waiver voluntarily and without any duress or coercion."
	]
};

export const agreements: Record<AgreementKind, Agreement> = { rental_agreement: RENTAL_AGREEMENT, liability_waiver: LIABILITY_WAIVER };

/** Shown once a rental agreement is signed and in the rental reminder email */
export const SAUNA_USE_INFO = {
	title: "Using your sauna",
	paragraphs: [
		"We are so excited for your sweating experience.",
		"Please remember to stay hydrated and open the door or leave the room if you are feeling overwhelmed by the heat.",
		"Please do not touch the furnace inside the sauna. You may pour water on the rocks, but please use the ladle provided.",
		"When building the fire, it helps to place a piece of cardboard on the bottom prior to building your fire. This allows you to slide the fire back into the furnace cavity without destroying the flame.",
		"In the burn box you will find small sticks, paper, and a pinecone to help you start the fire.",
		"Please ensure the wood box remains 3 meters away from the burning cavity.",
		"Please use the fire extinguisher provided if there are any unforeseen incidents."
	],
	contact: { name: "Colwyn", email: "info@ophirsaunas.ca" }
};

/** The plain-text record of exactly what was signed, stored with each signature */
export function agreementSnapshot(agreement: Agreement, name: string) {
	return [
		`Ophir Mobile Saunas: ${agreement.title} (version ${agreement.version})`,
		"",
		agreement.intro(name),
		"",
		...agreement.clauses.map((clause, i) => `[x] ${i + 1}. ${clause}`)
	].join("\n");
}
