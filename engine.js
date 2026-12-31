/* Evenstar-tools/roco-calculator MIT · see Evenstar-LICENSE.txt */
var Evenstar = (function(exports) {
	Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
	Object.freeze([
		"physicalAttack",
		"magicalAttack",
		"speed",
		"hp",
		"physicalDefense",
		"magicalDefense"
	]);
	//#endregion
	//#region src/domain/stat.js
	function clamp(value, minimum, maximum) {
		return Math.min(maximum, Math.max(minimum, value));
	}
	function normalizeDisplayIv(displayIv) {
		const numeric = Number(displayIv);
		return clamp(Number.isFinite(numeric) ? numeric : 0, 0, 100) / 6;
	}
	function statRound(value) {
		return Math.round(value);
	}
	function roundLegacyScaledStat(value, normalizedIv) {
		const floor = Math.floor(value);
		return normalizedIv === 0 && Math.abs(value - floor - .5) < Number.EPSILON * Math.max(100, Math.abs(value)) ? floor + 1 : statRound(value);
	}
	function calculatePanelStat({ spirit, kind, race, displayIv = 60, natureMultiplier = 1, level = 60 }) {
		const numericLevel = Number(level);
		if (!Number.isSafeInteger(numericLevel) || numericLevel < 1) throw new RangeError("level must be a positive integer");
		const normalizedIv = normalizeDisplayIv(displayIv);
		const isHp = kind === "hp";
		if (!isHp && numericLevel === 60) {
			const observed = spirit?.previewIdentity?.neutralPanel60?.[kind];
			if (observed && normalizedIv === 0 && Number(natureMultiplier) === 1 && Number(race) === observed.race && Number.isInteger(observed.value)) return observed.value;
			const raceTerm = Math.fround(Math.fround(Number(race) / 100) * 110);
			const ivTerm = Math.fround(Math.fround(3 * normalizedIv / 100) * 110);
			const base = statRound(Math.fround(raceTerm + ivTerm)) + 10;
			const nature = Number(natureMultiplier);
			return statRound(kind === "speed" ? base * nature : Math.fround(base * Math.fround(nature))) + 50;
		}
		if (isHp || kind === "speed") return statRound((roundLegacyScaledStat((isHp ? 2 * numericLevel + 50 : numericLevel + 50) / 100 * (Number(race) + 3 * normalizedIv), normalizedIv) + (isHp ? numericLevel + 10 : 10)) * Number(natureMultiplier)) + (isHp ? 100 : 50);
		const qualifiedRace = Math.fround(Number(race) + 3 * normalizedIv);
		const racePercent = Math.fround(qualifiedRace / 100);
		const base = statRound(Math.fround(racePercent * (numericLevel + 50))) + 10;
		return statRound(Math.fround(base * Math.fround(Number(natureMultiplier)))) + 50;
	}
	//#endregion
	//#region src/domain/damage.js
	function finiteNumber(value, fallback) {
		if (value === null || value === void 0 || value === "") return fallback;
		const numeric = Number(value);
		return Number.isFinite(numeric) ? numeric : fallback;
	}
	Object.freeze({
		calculationPower: "preserve",
		damageNumerator: "round-half-up",
		displayedPower: "floor",
		effectiveSkillPower: "floor",
		finalOneHitDamage: "floor",
		hitCount: "floor-then-multiply",
		oneHitDamage: "floor"
	});
	function snapBoundary(value, boundary) {
		const tolerance = Math.min(1e-9, 8 * Number.EPSILON * Math.max(1, Math.abs(value)));
		return Math.abs(value - boundary) <= tolerance ? boundary : value;
	}
	function snapToInteger(value) {
		return snapBoundary(value, Math.round(value));
	}
	function roundHalfUp(value) {
		return Math.round(snapBoundary(value, Math.floor(value) + .5));
	}
	function floorDamageValue(value) {
		return Math.floor(snapToInteger(finiteNumber(value, 0)));
	}
	function roundDamageNumerator(value) {
		return roundHalfUp(finiteNumber(value, 0));
	}
	function floorOneHitDamage(value) {
		return floorDamageValue(value);
	}
	function normalizeDamageHitCount(value) {
		return Math.max(1, Math.floor(finiteNumber(value, 1)));
	}
	function damageLevelCoefficient(level = 60) {
		return (finiteNumber(level, 60) * 45 / 100 + 10) / 41;
	}
	function calculateDamage(input) {
		const attackerStat = finiteNumber(input.attackerStat, 0);
		const displayedPower = finiteNumber(input.displayedPower, 0);
		const defenderDefense = finiteNumber(input.defenderDefense, 0);
		const reduction = Math.max(0, finiteNumber(input.damageReductionMultiplier, 1));
		const hitCount = normalizeDamageHitCount(input.hitCount);
		const finalMultiplier = Math.max(0, finiteNumber(input.finalDamageMultiplier, 1));
		const level = finiteNumber(input.level, 60);
		if (defenderDefense <= 0) throw new RangeError("defenderDefense must be greater than zero");
		const coefficient = damageLevelCoefficient(level);
		const unroundedNumerator = attackerStat * displayedPower * coefficient;
		const numerator = roundDamageNumerator(unroundedNumerator);
		const unroundedOneHit = numerator / defenderDefense * reduction;
		const oneHit = floorOneHitDamage(unroundedOneHit);
		const multiHit = oneHit * hitCount;
		const finalOneHit = floorOneHitDamage(oneHit * finalMultiplier);
		return {
			coefficient,
			unroundedNumerator,
			numerator,
			unroundedOneHit,
			oneHit,
			finalOneHit,
			multiHit,
			total: finalOneHit * hitCount
		};
	}
	Object.freeze([
		"普通",
		"草",
		"火",
		"水",
		"光",
		"地",
		"冰",
		"龙",
		"电",
		"毒",
		"虫",
		"武",
		"翼",
		"萌",
		"幽",
		"恶",
		"机械",
		"幻"
	]);
	const BUILTIN_RELATIONS = Object.freeze({
		普通: {
			strongAgainst: [],
			resistedBy: [
				"地",
				"幽",
				"机械"
			]
		},
		草: {
			strongAgainst: [
				"水",
				"光",
				"地"
			],
			resistedBy: [
				"火",
				"龙",
				"毒",
				"虫",
				"翼",
				"机械"
			]
		},
		火: {
			strongAgainst: [
				"草",
				"冰",
				"虫",
				"机械"
			],
			resistedBy: [
				"水",
				"地",
				"龙"
			]
		},
		水: {
			strongAgainst: [
				"火",
				"地",
				"机械"
			],
			resistedBy: [
				"草",
				"冰",
				"龙"
			]
		},
		光: {
			strongAgainst: ["幽", "恶"],
			resistedBy: ["草", "冰"]
		},
		地: {
			strongAgainst: [
				"火",
				"冰",
				"电",
				"毒"
			],
			resistedBy: ["草", "武"]
		},
		冰: {
			strongAgainst: [
				"草",
				"地",
				"龙",
				"翼"
			],
			resistedBy: [
				"火",
				"冰",
				"机械"
			]
		},
		龙: {
			strongAgainst: ["龙"],
			resistedBy: ["机械"]
		},
		电: {
			strongAgainst: ["水", "翼"],
			resistedBy: [
				"草",
				"地",
				"龙",
				"电"
			]
		},
		毒: {
			strongAgainst: ["草", "萌"],
			resistedBy: [
				"地",
				"毒",
				"幽",
				"机械"
			]
		},
		虫: {
			strongAgainst: [
				"草",
				"恶",
				"幻"
			],
			resistedBy: [
				"火",
				"毒",
				"武",
				"翼",
				"萌",
				"幽",
				"机械"
			]
		},
		武: {
			strongAgainst: [
				"普通",
				"地",
				"冰",
				"恶",
				"机械"
			],
			resistedBy: [
				"毒",
				"虫",
				"翼",
				"萌",
				"幽",
				"幻"
			]
		},
		翼: {
			strongAgainst: [
				"草",
				"虫",
				"武"
			],
			resistedBy: [
				"地",
				"龙",
				"电",
				"机械"
			]
		},
		萌: {
			strongAgainst: [
				"龙",
				"武",
				"恶"
			],
			resistedBy: [
				"火",
				"毒",
				"机械"
			]
		},
		幽: {
			strongAgainst: [
				"光",
				"幽",
				"幻"
			],
			resistedBy: ["普通", "恶"]
		},
		恶: {
			strongAgainst: [
				"毒",
				"萌",
				"幽"
			],
			resistedBy: [
				"光",
				"武",
				"恶"
			]
		},
		机械: {
			strongAgainst: [
				"地",
				"冰",
				"萌"
			],
			resistedBy: [
				"火",
				"水",
				"电",
				"机械"
			]
		},
		幻: {
			strongAgainst: ["毒", "武"],
			resistedBy: [
				"光",
				"机械",
				"幻"
			]
		}
	});
	function getBuiltinSingleMultiplier(attackType, defenderType) {
		const relation = BUILTIN_RELATIONS[attackType];
		if (!relation || !BUILTIN_RELATIONS[defenderType]) return 1;
		if (relation.strongAgainst.includes(defenderType)) return 2;
		if (relation.resistedBy.includes(defenderType)) return .5;
		return 1;
	}
	function getMatrixSingleMultiplier(attackType, defenderType, chart) {
		const attackIndex = chart.types.indexOf(attackType);
		const defenderIndex = chart.types.indexOf(defenderType);
		const value = chart.matrix?.[attackIndex]?.[defenderIndex];
		return Number.isFinite(value) && value >= 0 ? value : 1;
	}
	function getTypeMultiplier(attackType, defenderTypes, chart = void 0) {
		const uniqueDefenderTypes = [...new Set((Array.isArray(defenderTypes) ? defenderTypes : [defenderTypes]).filter(Boolean))];
		const usesMatrix = Array.isArray(chart?.types) && Array.isArray(chart?.matrix);
		const rawMultiplier = uniqueDefenderTypes.reduce((multiplier, defenderType) => {
			return multiplier * (usesMatrix ? getMatrixSingleMultiplier(attackType, defenderType, chart) : getBuiltinSingleMultiplier(attackType, defenderType));
		}, 1);
		if (rawMultiplier === 0) return 0;
		if (rawMultiplier >= 4) return 3;
		if (rawMultiplier <= .25) return .25;
		return rawMultiplier;
	}
	//#endregion
	//#region src/domain/natures.js
	const PRIMARY_NATURES = [
		[
			"bold",
			"大胆",
			"physicalAttack",
			"physicalDefense"
		],
		[
			"adamant",
			"固执",
			"physicalAttack",
			"magicalAttack"
		],
		[
			"naughty",
			"调皮",
			"physicalAttack",
			"magicalDefense"
		],
		[
			"brave",
			"勇敢",
			"physicalAttack",
			"speed"
		],
		[
			"defiant",
			"逞强",
			"physicalAttack",
			"hp"
		],
		[
			"steady",
			"稳重",
			"physicalDefense",
			"physicalAttack"
		],
		[
			"naive",
			"天真",
			"physicalDefense",
			"magicalAttack"
		],
		[
			"lazy",
			"懒散",
			"physicalDefense",
			"magicalDefense"
		],
		[
			"relaxed",
			"悠闲",
			"physicalDefense",
			"speed"
		],
		[
			"frank",
			"坦率",
			"physicalDefense",
			"hp"
		],
		[
			"smart",
			"聪明",
			"magicalAttack",
			"physicalAttack"
		],
		[
			"focused",
			"专注",
			"magicalAttack",
			"physicalDefense"
		],
		[
			"paranoid",
			"偏执",
			"magicalAttack",
			"magicalDefense"
		],
		[
			"calm",
			"冷静",
			"magicalAttack",
			"speed"
		],
		[
			"rational",
			"理性",
			"magicalAttack",
			"hp"
		],
		[
			"vigilant",
			"警惕",
			"magicalDefense",
			"physicalAttack"
		],
		[
			"gentle",
			"温顺",
			"magicalDefense",
			"physicalDefense"
		],
		[
			"shy",
			"害羞",
			"magicalDefense",
			"magicalAttack"
		],
		[
			"cautious",
			"慎重",
			"magicalDefense",
			"speed"
		],
		[
			"anxious",
			"焦虑",
			"magicalDefense",
			"hp"
		],
		[
			"timid",
			"胆小",
			"speed",
			"physicalAttack"
		],
		[
			"hasty",
			"急躁",
			"speed",
			"physicalDefense"
		],
		[
			"cheerful",
			"开朗",
			"speed",
			"magicalAttack"
		],
		[
			"rash",
			"莽撞",
			"speed",
			"magicalDefense"
		],
		[
			"enthusiastic",
			"热情",
			"speed",
			"hp"
		],
		[
			"silent",
			"沉默",
			"hp",
			"physicalAttack"
		],
		[
			"melancholy",
			"忧郁",
			"hp",
			"physicalDefense"
		],
		[
			"peaceful",
			"平和",
			"hp",
			"magicalAttack"
		],
		[
			"careless",
			"粗心",
			"hp",
			"magicalDefense"
		],
		[
			"grounded",
			"踏实",
			"hp",
			"speed"
		]
	];
	Object.freeze({
		hp: "生命",
		magicalAttack: "魔攻",
		magicalDefense: "魔防",
		physicalAttack: "物攻",
		physicalDefense: "物防",
		speed: "速度"
	});
	Object.freeze([
		"hp",
		"physicalAttack",
		"magicalAttack",
		"speed",
		"physicalDefense",
		"magicalDefense"
	]);
	function createNature([id, name, upStat, downStat]) {
		return Object.freeze({
			downStat,
			id,
			multipliers: Object.freeze({
				[downStat]: .9,
				[upStat]: 1.2
			}),
			name,
			upStat
		});
	}
	const neutral = Object.freeze({
		downStat: null,
		id: "neutral",
		multipliers: Object.freeze({}),
		name: "普通",
		upStat: null
	});
	const NATURES = Object.freeze([neutral, ...PRIMARY_NATURES.map(createNature)]);
	new Map(NATURES.map((nature) => [nature.id, nature]));
	new Map(NATURES.map((nature) => [nature.name, nature.id]));
	Object.freeze({
		hp: "grounded",
		magicalAttack: "smart",
		magicalDefense: "shy",
		physicalAttack: "adamant",
		physicalDefense: "naive",
		speed: "timid"
	});
	Object.freeze({
		attacker: Object.freeze({
			hp: "melancholy",
			magicalAttack: "smart",
			magicalDefense: "gentle",
			physicalAttack: "adamant",
			physicalDefense: "lazy",
			speed: "hasty"
		}),
		defender: Object.freeze({
			hp: "silent",
			magicalAttack: "smart",
			magicalDefense: "vigilant",
			physicalAttack: "adamant",
			physicalDefense: "steady",
			speed: "timid"
		})
	});
	Object.freeze({
		hp: Object.freeze({
			bothOrNeither: "grounded",
			magical: "silent",
			physical: "peaceful"
		}),
		magicalAttack: Object.freeze({
			bothOrNeither: "calm",
			magical: "smart",
			physical: "calm"
		}),
		magicalDefense: Object.freeze({
			bothOrNeither: "cautious",
			magical: "vigilant",
			physical: "shy"
		}),
		physicalAttack: Object.freeze({
			bothOrNeither: "brave",
			magical: "brave",
			physical: "adamant"
		}),
		physicalDefense: Object.freeze({
			bothOrNeither: "relaxed",
			magical: "steady",
			physical: "naive"
		}),
		speed: Object.freeze({
			bothOrNeither: "rash",
			magical: "timid",
			physical: "cheerful"
		})
	});
	//#endregion
	//#region src/domain/skill-result/numeric.js
	function clampAbilityStage(value) {
		return Math.min(99, Math.max(-99, Number(value) || 0));
	}
	function abilityAdjustedStat(value, stage) {
		const percent = clampAbilityStage(stage) * 10;
		const numerator = 100 + Math.max(percent, 0);
		const denominator = 100 + Math.max(-percent, 0);
		return Number(value) * numerator / denominator;
	}
	function defenseStatForDamage(value, stage) {
		const adjusted = abilityAdjustedStat(value, stage);
		return clampAbilityStage(stage) < 0 ? adjusted : Math.floor(adjusted);
	}
	//#endregion
	exports.NATURES = NATURES;
	exports.abilityAdjustedStat = abilityAdjustedStat;
	exports.calculateDamage = calculateDamage;
	exports.calculatePanelStat = calculatePanelStat;
	exports.defenseStatForDamage = defenseStatForDamage;
	exports.getTypeMultiplier = getTypeMultiplier;
	return exports;
})({});
