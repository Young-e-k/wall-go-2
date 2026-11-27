
import { initializeApp } from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import { getAuth, signInAnonymously } from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    getDatabase, ref, set, get,
    onValue, runTransaction
} from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

// Firebase 연결
const firebaseConfig = {
    apiKey: "AIzaSyC-scuy-rykR2Fsl9iIm7WdimheFfDOp7I",
    authDomain: "wall-go-2-e74c3.firebaseapp.com",
    databaseURL: "https://wall-go-2-e74c3-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "wall-go-2-e74c3",
    storageBucket: "wall-go-2-e74c3.firebasestorage.app",
    messagingSenderId: "917927224499",
    appId: "1:917927224499:web:ffaf0affd354badf433cc6"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

let uid = null;
let roomRef = null;
let myColor = null;
let roomData = null;
let busy = false;
let roomId = null;

const originalClickCell = window.clickCell;
const originalClickWall = window.clickWall;
const originalReset = window.resetGame;
const originalRender = window.render;

const onlineStatus =
    document.getElementById("onlineStatus");

// 게임 상태 저장
function saveState() {
    return JSON.stringify({
        pieces,
        walls: [...walls],
        currentPlayer,
        selectedId: selected ? selected.id : null,
        phase,
        setupIndex,
        gameOver,
        resultMessage
    });
}

// 상대방의 게임 상태 불러오기
function loadState(state) {
    const data = JSON.parse(state);

    pieces = data.pieces;
    walls = new Set(data.walls);
    currentPlayer = data.currentPlayer;
    phase = data.phase;
    setupIndex = data.setupIndex;
    gameOver = data.gameOver;
    resultMessage = data.resultMessage;

    selected = pieces.find(
        p => p.id === data.selectedId
    ) || null;

    possibleMoves = [];

    originalRender();
    updateStatus();
}

// 익명 로그인
async function login() {
    const result = await signInAnonymously(auth);
    uid = result.user.uid;
}

// 온라인 상태 표시
function updateStatus() {
    if (!roomData) return;

    const color =
        myColor === "red" ? "빨강" : "파랑";

    if (!roomData.guest) {
        onlineStatus.textContent =
            "친구의 접속을 기다리는 중... (1/2)";
        return;
    }

    onlineStatus.textContent =
        `온라인 연결 완료! (2/2) · 내 말: ${color}`;

    if (gameOver) return;

    if (!isMyTurn()) {
        statusBox.textContent +=
            " | 상대방 차례입니다.";
    }
}

// 내 차례인지 확인
function isMyTurn() {
    if (!roomRef) return true;
    if (!roomData || !roomData.guest) return false;
    if (gameOver) return false;

    if (phase === "setup") {
        return setupOrder[setupIndex] === myColor;
    }

    return currentPlayer === myColor;
}

// 실시간 데이터 수신
function listenRoom() {
    onValue(roomRef, snapshot => {
        const data = snapshot.val();

        if (!data) return;

        roomData = data;
        loadState(data.game);

    }, error => {
        onlineStatus.textContent =
            "연결 오류: " + error.message;
    });
}

// 방 생성
window.createRoom = async function () {
    if (busy || roomRef) return;

    busy = true;

    try {
        await login();

        roomId = crypto.randomUUID();

        originalReset();

        const newRoom = ref(db, "rooms/" + roomId);

        await set(newRoom, {
            host: uid,
            game: saveState()
        });

        roomRef = newRoom;
        myColor = "red";

        const url = new URL(location.href);
        url.searchParams.set("room", roomId);

        history.replaceState(null, "", url);

        document.getElementById("inviteLink").value =
            url.href;

        document.getElementById("inviteArea").hidden =
            false;

        document.getElementById("createRoomButton").hidden =
            true;

        listenRoom();

    } catch (error) {
        alert("방 생성 실패: " + error.message);
    } finally {
        busy = false;
    }
};

// 초대 링크로 방 참여
async function joinRoom(id) {
    busy = true;

    try {
        await login();

        if (!/^[a-f0-9-]{36}$/i.test(id)) {
            throw new Error("잘못된 초대 링크입니다.");
        }

        const target = ref(db, "rooms/" + id);
        const snapshot = await get(target);
        const data = snapshot.val();

        if (!data) {
            throw new Error("존재하지 않는 방입니다.");
        }

        if (data.host === uid) {
            myColor = "red";

        } else if (data.guest === uid) {
            myColor = "blue";

        } else if (!data.guest) {

            const result = await runTransaction(
                target,
                room => {
                    if (!room || room.guest) return;
                    return { ...room, guest: uid };
                },
                { applyLocally: false }
            );

            if (!result.committed) {
                throw new Error("이미 가득 찬 방입니다.");
            }

            myColor = "blue";

        } else {
            throw new Error("이미 가득 찬 방입니다.");
        }

        roomRef = target;
        roomId = id;

        document.getElementById("createRoomButton").hidden =
            true;

        listenRoom();

    } catch (error) {
        onlineStatus.textContent =
            "입장 실패: " + error.message;
    } finally {
        busy = false;
    }
}

// 초대 링크 복사
window.copyInvite = async function () {
    const link =
        document.getElementById("inviteLink").value;

    try {
        await navigator.clipboard.writeText(link);
        alert("초대 링크가 복사되었습니다!");
    } catch {
        alert("링크를 직접 복사해 주세요.");
    }
};

// 게임 행동을 데이터베이스에 반영
async function syncAction(action) {
    if (busy) return;

    if (!roomRef) {
        action();
        return;
    }

    if (!isMyTurn()) return;

    busy = true;

    const previous = roomData.game;
    const before = saveState();

    try {
        action();

        const after = saveState();

        if (before === after) return;

        const result = await runTransaction(
            roomRef,
            room => {
                if (!room || !room.guest) return;
                if (room.game !== previous) return;

                return {
                    ...room,
                    game: after
                };
            },
            { applyLocally: false }
        );

        if (!result.committed) {
            const latest = await get(roomRef);
            roomData = latest.val();
            loadState(roomData.game);
        }

    } catch (error) {
        if (roomData) loadState(roomData.game);
        alert("동기화 실패: " + error.message);
    } finally {
        busy = false;
    }
}

// 기존 게임 클릭 기능에 온라인 기능 추가
window.clickCell = function (r, c) {
    syncAction(() => originalClickCell(r, c));
};

window.clickWall = function (key) {
    syncAction(() => originalClickWall(key));
};

window.resetGame = function () {
    if (busy) return;

    if (roomRef) {
        alert("온라인 게임 중에는 초기화할 수 없습니다.");
        return;
    }

    originalReset();
};

// 기존 화면 이벤트 다시 연결
originalRender();

// 초대 링크 확인
const inviteRoom =
    new URLSearchParams(location.search).get("room");

if (inviteRoom) {
    joinRoom(inviteRoom);
}
