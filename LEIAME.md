# 🎁 Amigo Secreto da Família

Site para o amigo secreto da família. A pessoa entra pelo link, coloca nome, e-mail e o que quer ganhar. O organizador acompanha quem já entrou e faz o sorteio. Depois cada um volta com e-mail e senha e vê quem tirou.

- **Funciona no celular** (foi feito primeiro para celular).
- **Desejos**: até 3 ideias de presente com link de exemplo, ou "me surpreenda" com categorias. Tem também tamanho de roupa e de calçado, o estilo da pessoa e o que evitar.
- **Segredo de verdade**: o resultado de cada pessoa é criptografado com a senha dela. Ninguém consegue consultar quem tirou quem, nem o organizador pelo painel.
- **Organizador**: vê quem entrou e o que cada um quer, define quem não pode tirar quem (casais, por exemplo), sorteia, vê quem já abriu o resultado e manda convites e lembretes pelo WhatsApp.
- **Grátis**: o site fica no GitHub Pages e os dados no Firebase, no plano gratuito.

> Antes de configurar, o site roda em **modo demonstração**: os dados ficam só no aparelho de quem abre. Serve para testar. No admin, a senha é `demo`.

---

## Parte 1 — Banco de dados grátis (Firebase), uns 10 minutos

1. Acesse **https://console.firebase.google.com** com sua conta Google e clique em **Criar um projeto**.
   Dê um nome (ex.: `amigo-secreto-familia`), **desative o Google Analytics** e conclua.

2. Na tela inicial do projeto, clique no ícone **Web `</>`**.
   Apelido: `site`. **Não** marque "Firebase Hosting". Clique em **Registrar app**.
   Vai aparecer um bloco `const firebaseConfig = { apiKey: ..., ... }`.
   **Copie os valores** e cole no arquivo **`config.js`**, no lugar dos campos vazios.

3. No menu da esquerda: **Criação → Firestore Database → Criar banco de dados**.
   - Local: **`southamerica-east1 (São Paulo)`**
   - Modo: **produção**
   - Clique em **Criar**.

4. Ainda no Firestore, abra a aba **Regras**. Apague tudo e cole o conteúdo do arquivo **`firestore.rules`**.
   **Troque `SEU-EMAIL@gmail.com` pelo seu e-mail** (o de organizador) e clique em **Publicar**.

5. No menu: **Criação → Authentication → Vamos começar**.
   - Em "Provedores de login", escolha **E-mail/senha**, ative a primeira chave e **Salve**.
   - Na aba **Usuários**, clique em **Adicionar usuário**. Use **o mesmo e-mail do passo 4** e crie uma senha de organizador.

Pronto. O banco está protegido: as regras deixam só o seu e-mail ver a lista de participantes e fazer o sorteio.

> Os dados do `config.js` **não são secretos**. É normal ficarem no GitHub público, porque quem protege as informações são as regras do passo 4.

---

## Parte 2 — Publicar no GitHub Pages (grátis)

Cada repositório do GitHub pode ter o próprio site. **Você não precisa apagar nenhum outro projeto.**

1. Em **https://github.com/new**, crie um repositório chamado `amigo-secreto`, marque **Public** e clique em **Create repository**.
2. Na página do repositório vazio, clique em **"uploading an existing file"**.
   Arraste **todos os arquivos desta pasta** (`index.html`, `style.css`, `app.js`, `store.js`, `cripto.js`, `config.js`, `firestore.rules` e `LEIAME.md`) e clique em **Commit changes**.
3. Vá em **Settings → Pages**. Em "Branch", escolha **`main`** e **`/ (root)`**, depois clique em **Save**.
4. Espere 1 ou 2 minutos. O site fica em:
   **`https://SEU-USUARIO.github.io/amigo-secreto/`**

> Para alterar algo depois (ex.: o `config.js`), abra o arquivo no GitHub, clique no lápis ✏️, edite e faça o *commit*. O site atualiza em 1 ou 2 minutos.
> Depois, no `index.html`, troque **todos** os `?v=` por um número novo (ex.: de `?v=2` para `?v=3`). Assim quem já tinha aberto o site recebe a versão nova sozinho, sem ficar preso na cópia guardada no celular.

---

## Parte 3 — Usando

1. Abra o site e toque em **Área do organizador**, no rodapé. Entre com o e-mail e a senha do passo 5.
2. Preencha nome do evento, data, local e valor, depois toque em **Abrir inscrições**.
3. Na aba **Pessoas**, toque em **Enviar convite no WhatsApp** e mande no grupo da família.
4. Acompanhe quem já entrou e o que cada um pediu.
5. Se quiser, na aba **Sorteio**, adicione quem não pode tirar quem (casais, por exemplo).
6. Toque em **Sortear agora** e avise a família pelo botão do WhatsApp.
7. Cada pessoa entra com e-mail e senha, toca no presente 🎁 e vê quem tirou e o que essa pessoa quer.
8. Na aba Sorteio dá para ver quem **já abriu** o resultado e mandar lembrete para quem falta.

**Você também participa?** Entre pelo "Quero participar", igual a todo mundo. Assim nem você sabe quem tirou quem.

### Perguntas comuns

- **Alguém esqueceu a senha.** Ninguém consegue recuperar, porque é ela que tranca o segredo. No painel, remova a pessoa e peça para ela se inscrever de novo. Se o sorteio já foi feito, ele é desfeito e você precisa sortear de novo.
- **Alguém sem celular.** Inscreva a pessoa pelo seu celular em "Quero participar" e **desmarque** "Lembrar de mim".
- **A pessoa quer mudar o pedido.** Ela entra em "Minha área" e toca em **Editar**. Quem tirou ela vê sempre a versão mais nova.
- **Ano que vem.** Na aba **Evento**, use **Começar do zero**.
- **Limites do plano grátis.** O Firebase grátis aguenta dezenas de milhares de acessos por dia. Para a família, sobra.

---

## Arquivos

| Arquivo | O que é |
|---|---|
| `index.html` | Página principal |
| `style.css` | Visual (cores, tamanhos, animações) |
| `app.js` | Telas e funcionamento |
| `store.js` | Ligação com o banco (Firebase ou modo demonstração) |
| `cripto.js` | Criptografia que protege o sorteio |
| `config.js` | **Onde você cola os dados do Firebase** |
| `firestore.rules` | Regras de segurança, para colar no Firebase |
