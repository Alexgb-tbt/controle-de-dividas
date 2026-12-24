# Controle de Dívidas

Controle simples e responsivo para acompanhar dívidas mensais, recorrências, salários e saldo. A autenticação e os dados ficam no Supabase; o GitHub Pages publica somente os arquivos da interface.

## Publicação

Cada atualização enviada para `main` publica o app no GitHub Pages:

https://alexgb-tbt.github.io/controle-de-dividas/

## Configuração do Supabase

Em **Authentication > URL Configuration**, defina a URL do app como `https://alexgb-tbt.github.io/controle-de-dividas/` e inclua essa URL na lista de redirecionamentos permitidos.

`index.html` usa a chave publicável do Supabase, apropriada para apps no navegador. Nunca coloque uma chave `service_role` ou outra chave secreta nos arquivos públicos.

Se houver dados salvos na prévia local, entre nela com sua conta antes de usar o link publicado. Isso sincroniza os dados locais com o Supabase; depois, use a mesma conta nos outros dispositivos.
