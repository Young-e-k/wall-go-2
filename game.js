
const SIZE = 7;
const DIRECTIONS = [
    [-1, 0], [1, 0],
    [0, -1], [0, 1]
];

let pieces = [];
let walls = new Set();
let currentPlayer = "red";
let selected = null;
let possibleMoves = [];
let phase = "setup";
let setupIndex = 0;
let gameOver = false;
let resultMessage = "";

const setupOrder = ["red", "blue", "blue", "red"];

const board = document.getElementById("board");
const statusBox = document.getElementById("status");

// 게임 초기화
function resetGame() {
    pieces = [
        { id: 0, player: "red", type: "circle", r: 1, c: 1 },
        { id: 1, player: "red", type: "circle", r: 5, c: 5 },
        { id: 2, player: "blue", type: "circle", r: 1, c: 5 },
        { id: 3, player: "blue", type: "circle", r: 5, c: 1 }
    ];

    walls = new Set();
    currentPlayer = "red";
    selected = null;
    possibleMoves = [];
    phase = "setup";
    setupIndex = 0;
    gameOver = false;
    resultMessage = "";

    render();
}

function playerName(player) {
    return player === "red" ? "빨강" : "파랑";
}

function inBoard(r, c) {
    return r >= 0 && r < SIZE &&
           c >= 0 && c < SIZE;
}

function pieceAt(r, c) {
    return pieces.find(p => p.r === r && p.c === c);
}

// 벽의 고유 번호 생성
function wallKey(r1, c1, r2, c2) {
    const a = r1 * SIZE + c1;
    const b = r2 * SIZE + c2;

    return `${Math.min(a, b)}-${Math.max(a, b)}`;
}

function hasWall(r1, c1, r2, c2) {
    return walls.has(wallKey(r1, c1, r2, c2));
}

function canStep(r1, c1, r2, c2) {
    return inBoard(r2, c2) &&
           !pieceAt(r2, c2) &&
           !hasWall(r1, c1, r2, c2);
}

// 설치 가능한 벽 탐색
function availableWalls(r, c) {
    const result = [];

    for (const [dr, dc] of DIRECTIONS) {
        const nr = r + dr;
        const nc = c + dc;

        if (!inBoard(nr, nc)) continue;

        const key = wallKey(r, c, nr, nc);

        if (!walls.has(key)) {
            result.push(key);
        }
    }

    return result;
}

// 말의 이동 가능 위치 계산
function getMoves(piece) {
    const moves = [];

    function addMove(r, c) {
        if (availableWalls(r, c).length === 0) return;

        if (!moves.some(m => m.r === r && m.c === c)) {
            moves.push({ r, c });
        }
    }

    for (const [dr, dc] of DIRECTIONS) {
        const r1 = piece.r + dr;
        const c1 = piece.c + dc;

        if (!canStep(piece.r, piece.c, r1, c1)) {
            continue;
        }

        addMove(r1, c1);

        if (piece.type === "square") {
            const r2 = r1 + dr;
            const c2 = c1 + dc;

            if (canStep(r1, c1, r2, c2)) {
                addMove(r2, c2);
            }
        } else {
            const turns = [
                [-dc, dr],
                [dc, -dr]
            ];

            for (const [tr, tc] of turns) {
                const r2 = r1 + tr;
                const c2 = c1 + tc;

                if (canStep(r1, c1, r2, c2)) {
                    addMove(r2, c2);
                }
            }
        }
    }

    return moves;
}

// 게임판 클릭
function clickCell(r, c) {
    if (gameOver) return;

    const piece = pieceAt(r, c);

    // 초기 사각 말 배치
    if (phase === "setup") {
        if (piece) return;

        pieces.push({
            id: pieces.length,
            player: setupOrder[setupIndex],
            type: "square",
            r,
            c
        });

        setupIndex++;

        if (setupIndex === setupOrder.length) {
            phase = "move";
            currentPlayer = "red";
            checkGameEnd();
        }

        render();
        return;
    }

    if (phase !== "move") return;

    if (piece && piece.player === currentPlayer) {
        selected = piece;
        possibleMoves = getMoves(piece);
        render();
        return;
    }

    if (
        selected &&
        possibleMoves.some(m => m.r === r && m.c === c)
    ) {
        selected.r = r;
        selected.c = c;

        phase = "wall";
        possibleMoves = [];

        render();
    }
}

// 벽 설치 및 턴 전환
function clickWall(key) {
    if (gameOver || phase !== "wall" || !selected) {
        return;
    }

    const validWalls = availableWalls(
        selected.r,
        selected.c
    );

    if (!validWalls.includes(key)) return;

    walls.add(key);

    selected = null;
    possibleMoves = [];
    phase = "move";

    currentPlayer =
        currentPlayer === "red" ? "blue" : "red";

    checkGameEnd();
    render();
}

// BFS 알고리즘을 활용한 영역 탐색
function calculateTerritories() {
    const visited = new Set();
    const regions = [];

    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {

            const start = r * SIZE + c;

            if (visited.has(start)) continue;

            const queue = [[r, c]];
            const cells = [];
            const owners = new Set();

            visited.add(start);

            for (let i = 0; i < queue.length; i++) {
                const [cr, cc] = queue[i];

                cells.push({ r: cr, c: cc });

                const piece = pieceAt(cr, cc);

                if (piece) {
                    owners.add(piece.player);
                }

                for (const [dr, dc] of DIRECTIONS) {
                    const nr = cr + dr;
                    const nc = cc + dc;
                    const key = nr * SIZE + nc;

                    if (!inBoard(nr, nc)) continue;
                    if (visited.has(key)) continue;
                    if (hasWall(cr, cc, nr, nc)) continue;

                    visited.add(key);
                    queue.push([nr, nc]);
                }
            }

            regions.push({
                cells,
                owners: [...owners]
            });
        }
    }

    return regions;
}

// 영역 점수 계산
function calculateScores(regions) {
    const scores = {
        red: 0,
        blue: 0,
        redLargest: 0,
        blueLargest: 0
    };

    for (const region of regions) {
        if (region.owners.length !== 1) continue;

        const owner = region.owners[0];
        const size = region.cells.length;

        scores[owner] += size;

        const key = owner + "Largest";

        scores[key] = Math.max(scores[key], size);
    }

    return scores;
}

function playerCanMove(player) {
    return pieces.some(
        p => p.player === player &&
             getMoves(p).length > 0
    );
}

// 승패 판정
function checkGameEnd() {
    const regions = calculateTerritories();

    const separated = regions.every(
        region => region.owners.length <= 1
    );

    const redCanMove = playerCanMove("red");
    const blueCanMove = playerCanMove("blue");

    if (separated || (!redCanMove && !blueCanMove)) {
        gameOver = true;

        const scores = calculateScores(regions);

        let winner = null;

        if (scores.red > scores.blue) {
            winner = "red";
        } else if (scores.blue > scores.red) {
            winner = "blue";
        } else if (scores.redLargest > scores.blueLargest) {
            winner = "red";
        } else if (scores.blueLargest > scores.redLargest) {
            winner = "blue";
        }

        resultMessage = winner
            ? `🏆 ${playerName(winner)} 승리! (${scores.red} : ${scores.blue})`
            : `무승부! (${scores.red} : ${scores.blue})`;

        return;
    }

    if (!playerCanMove(currentPlayer)) {
        currentPlayer =
            currentPlayer === "red" ? "blue" : "red";
    }
}

// 게임 화면 갱신
function render() {
    board.innerHTML = "";

    const regions = calculateTerritories();
    const scores = calculateScores(regions);
    const territoryMap = new Map();

    if (phase !== "setup") {
        for (const region of regions) {
            if (region.owners.length !== 1) continue;

            for (const cell of region.cells) {
                territoryMap.set(
                    `${cell.r},${cell.c}`,
                    region.owners[0]
                );
            }
        }
    }

    document.getElementById("redScore").textContent =
        phase === "setup" ? 0 : scores.red;

    document.getElementById("blueScore").textContent =
        phase === "setup" ? 0 : scores.blue;

    for (let gr = 0; gr < SIZE * 2 - 1; gr++) {
        for (let gc = 0; gc < SIZE * 2 - 1; gc++) {

            const element = document.createElement("div");

            if (gr % 2 === 0 && gc % 2 === 0) {
                const r = gr / 2;
                const c = gc / 2;

                element.className = "cell";

                const owner = territoryMap.get(`${r},${c}`);

                if (owner) {
                    element.classList.add(`territory-${owner}`);
                }

                const piece = pieceAt(r, c);

                if (piece) {
                    const token = document.createElement("div");

                    token.className =
                        `piece ${piece.player} ${piece.type}`;

                    element.appendChild(token);

                    if (selected && selected.id === piece.id) {
                        element.classList.add("selected");
                    }
                }

                if (
                    possibleMoves.some(
                        m => m.r === r && m.c === c
                    )
                ) {
                    element.classList.add("possible");
                }

                element.onclick = () => clickCell(r, c);

            } else if (gr % 2 !== gc % 2) {

                element.className = "wall-slot";

                let key;

                if (gr % 2 === 0) {
                    const r = gr / 2;
                    const c = (gc - 1) / 2;

                    key = wallKey(r, c, r, c + 1);
                } else {
                    const r = (gr - 1) / 2;
                    const c = gc / 2;

                    key = wallKey(r, c, r + 1, c);
                }

                if (walls.has(key)) {
                    element.classList.add("placed");
                }

                if (
                    phase === "wall" &&
                    selected &&
                    availableWalls(selected.r, selected.c)
                        .includes(key)
                ) {
                    element.classList.add("active");
                }

                element.onclick = () => clickWall(key);
            }

            board.appendChild(element);
        }
    }

    if (gameOver) {
        statusBox.textContent = resultMessage;

    } else if (phase === "setup") {
        statusBox.textContent =
            `${playerName(setupOrder[setupIndex])}: 사각 말을 배치하세요. (${setupIndex + 1}/4)`;

    } else if (phase === "move") {
        statusBox.textContent =
            `${playerName(currentPlayer)} 차례 — 이동할 말과 목적지를 선택하세요.`;

    } else {
        statusBox.textContent =
            `${playerName(currentPlayer)} — 노란색 위치에 벽을 설치하세요.`;
    }
}

// 게임 규칙 안내
function showRules() {
    alert(
        "벽바둑 II 게임 규칙\n\n" +
        "1. 각 플레이어는 원형 말 2개와 사각 말 2개를 사용합니다.\n" +
        "2. 사각 말은 직선으로 1~2칸 이동합니다.\n" +
        "3. 원형 말은 한 칸 또는 직각으로 꺾어 두 칸 이동합니다.\n" +
        "4. 다른 말이나 벽을 통과할 수 없습니다.\n" +
        "5. 이동한 후 말 주변에 벽을 하나 설치합니다.\n" +
        "6. 두 플레이어의 영역이 분리되면 종료합니다.\n" +
        "7. 확보한 영역이 더 넓은 플레이어가 승리합니다."
    );
}

// 게임 실행
resetGame();
