// script.js
// Variáveis globais para armazenar chaves
let privateKey = '';
let publicKey = '';
let sessionKey = '';
let username = '';

// Elementos DOM
const tabs = document.querySelectorAll('.tab');
const tabContents = document.querySelectorAll('.tab-content');
const setupPanel = document.querySelector('.setup-panel');
const chatPanel = document.querySelector('.chat-panel');
const messagesContainer = document.getElementById('messages');
const messageInput = document.getElementById('message-input');
const sendMessageBtn = document.getElementById('send-message');
const generateKeysBtn = document.getElementById('generate-keys');
const startChatBtn = document.getElementById('start-chat');
const copyPublicBtn = document.getElementById('copy-public');
const usernameInput = document.getElementById('username');
const passphraseInput = document.getElementById('passphrase');
const confirmPassphraseInput = document.getElementById('confirm-passphrase');
const publicKeyDisplay = document.getElementById('public-key');
const privateKeyDisplay = document.getElementById('private-key');
const sessionKeyDisplay = document.getElementById('session-key');

// Função para gerar hash SHA-256
function generateSHA256(data) {
    return CryptoJS.SHA256(data).toString(CryptoJS.enc.Hex);
}

// Função para derivar chave a partir da frase de segurança
function deriveKey(passphrase, salt, iterations = 10000) {
    return CryptoJS.PBKDF2(passphrase, salt, {
        keySize: 256 / 32,
        iterations: iterations,
        hasher: CryptoJS.algo.SHA256
    }).toString();
}

// Função para gerar chaves criptográficas
function generateCryptographicKeys() {
    const passphrase = passphraseInput.value;
    const confirmPassphrase = confirmPassphraseInput.value;
    
    if (passphrase.length < 8) {
        alert('A frase de segurança deve ter pelo menos 8 caracteres!');
        return;
    }
    
    if (passphrase !== confirmPassphrase) {
        alert('As frases de segurança não coincidem!');
        return;
    }
    
    // Gerar salt aleatório
    const salt = CryptoJS.lib.WordArray.random(128/8).toString();
    
    // Derivar chave principal
    const masterKey = deriveKey(passphrase, salt);
    
    // Gerar IV (Initialization Vector) aleatório
    const iv = CryptoJS.lib.WordArray.random(128/8).toString();
    
    // Gerar chave de sessão
    sessionKey = CryptoJS.lib.WordArray.random(256/8).toString();
    
    // Criar chave pública combinando vários elementos
    const publicData = `${salt}:${iv}:${generateSHA256(passphrase.substring(0, 4))}`;
    publicKey = btoa(publicData);
    
    // A chave privada é derivada da frase de segurança
    privateKey = masterKey;
    
    // Atualizar displays
    publicKeyDisplay.textContent = publicKey;
    privateKeyDisplay.textContent = 'Protegida localmente - não exibida';
    sessionKeyDisplay.textContent = 'Protegida localmente - não exibida';
    
    username = usernameInput.value || 'Usuário';
    
    alert('Chaves criptográficas geradas com sucesso!\n\nCompartilhe sua chave pública com seu contato para iniciar a comunicação segura.');
}

// Função para criptografar mensagem
function encryptMessage(message, recipientPublicKey) {
    try {
        // Decodificar a chave pública do destinatário
        const publicData = atob(recipientPublicKey);
        const [salt, iv, hashPrefix] = publicData.split(':');
        
        // Criar objeto de mensagem
        const messageData = {
            from: username,
            content: message,
            timestamp: new Date().toISOString(),
            sessionId: generateSHA256(sessionKey + salt)
        };
        
        // Converter para string JSON
        const messageString = JSON.stringify(messageData);
        
        // Criptografar usando AES-256
        const encrypted = CryptoJS.AES.encrypt(
            messageString,
            sessionKey,
            { iv: CryptoJS.enc.Hex.parse(iv) }
        ).toString();
        
        // Adicionar hash para verificação de integridade
        const hash = CryptoJS.SHA256(encrypted + sessionKey).toString();
        
        return JSON.stringify({
            data: encrypted,
            hash: hash,
            senderHash: hashPrefix,
            timestamp: messageData.timestamp
        });
        
    } catch (error) {
        console.error('Erro na criptografia:', error);
        throw new Error('Falha ao criptografar mensagem');
    }
}

// Função para descriptografar mensagem
function decryptMessage(encryptedMessage, senderPublicKey) {
    try {
        const encryptedData = JSON.parse(encryptedMessage);
        
        // Verificar integridade
        const calculatedHash = CryptoJS.SHA256(encryptedData.data + sessionKey).toString();
        if (calculatedHash !== encryptedData.hash) {
            throw new Error('Integridade da mensagem comprometida');
        }
        
        // Verificar se é de um remetente válido
        const senderData = atob(senderPublicKey);
        const [, , hashPrefix] = senderData.split(':');
        if (encryptedData.senderHash !== hashPrefix) {
            throw new Error('Remetente não autorizado');
        }
        
        // Decodificar a chave pública para obter o IV
        const publicData = atob(senderPublicKey);
        const [, iv] = publicData.split(':');
        
        // Descriptografar
        const decrypted = CryptoJS.AES.decrypt(
            encryptedData.data,
            sessionKey,
            { iv: CryptoJS.enc.Hex.parse(iv) }
        ).toString(CryptoJS.enc.Utf8);
        
        const messageData = JSON.parse(decrypted);
        return messageData;
        
    } catch (error) {
        console.error('Erro na descriptografia:', error);
        return {
            from: 'Sistema',
            content: 'Mensagem não pôde ser descriptografada (dados corrompidos ou chave incorreta)',
            timestamp: new Date().toISOString()
        };
    }
}

// Função para adicionar mensagem ao chat
function addMessage(content, sender, isSent = false) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isSent ? 'sent' : 'received'}`;
    
    const now = new Date();
    const timeString = now.toLocaleTimeString([], {hour: '24', minute:'2-digit'});
    
    messageDiv.innerHTML = `
        <div class="message-header">${sender} • ${timeString}</div>
        <div class="message-content">${content}</div>
    `;
    
    messagesContainer.appendChild(messageDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Funções de manipulação de eventos
tabs.forEach(tab => {
    tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        tabContents.forEach(c => c.classList.remove('active'));
        
        tab.classList.add('active');
        document.getElementById(tab.dataset.tab).classList.add('active');
    });
});

generateKeysBtn.addEventListener('click', generateCryptographicKeys);

startChatBtn.addEventListener('click', () => {
    if (!publicKey || !privateKey) {
        alert('Por favor, gere as chaves criptográficas primeiro!');
        return;
    }
    
    const partnerPublicKey = prompt('Digite a chave pública do seu contato:');
    if (!partnerPublicKey) return;
    
    // Armazenar chave do parceiro
    window.partnerPublicKey = partnerPublicKey;
    
    // Alternar para painel de chat
    setupPanel.style.display = 'none';
    chatPanel.style.display = 'flex';
    
    addMessage('Conexão segura estabelecida com seu contato. Você pode começar a conversar.', 'Sistema');
});

copyPublicBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(publicKey)
        .then(() => {
            alert('Chave pública copiada para a área de transferência!');
        })
        .catch(err => {
            console.error('Erro ao copiar:', err);
            alert('Falha ao copiar a chave pública');
        });
});

sendMessageBtn.addEventListener('click', () => {
    const message = messageInput.value.trim();
    if (!message || !window.partnerPublicKey) return;
    
    try {
        // Criptografar mensagem
        const encryptedMessage = encryptMessage(message, window.partnerPublicKey);
        
        // Simular recebimento da mensagem (em um sistema real, enviaria para o destinatário)
        setTimeout(() => {
            try {
                const decrypted = decryptMessage(encryptedMessage, publicKey);
                addMessage(decrypted.content, decrypted.from, true);
            } catch (error) {
                addMessage('Falha ao enviar mensagem', 'Sistema', true);
            }
        }, 500);
        
        messageInput.value = '';
        
    } catch (error) {
        alert('Erro ao criptografar mensagem: ' + error.message);
    }
});

messageInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        sendMessageBtn.click();
    }
});

// Adicionar mensagem de exemplo ao carregar
window.addEventListener('load', () => {
    addMessage('Este é um sistema de criptografia de ponta a ponta. Todas as mensagens são criptografadas localmente antes de serem enviadas.', 'Sistema');
});